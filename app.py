"""OMR Sheet Auto-Grading Software - web app (Streamlit).

Run locally:   streamlit run app.py
"""
from __future__ import annotations

import base64
import hashlib
from html import escape
from pathlib import Path

import cv2
import pandas as pd
import streamlit as st

from omr_grader import __version__
from omr_grader.demo import classroom_example
from omr_grader.guided_camera import guided_camera
from omr_grader.engine import (GRADE_BANDS, MAX_RELIABLE_QUESTIONS, OMRConfig, encode_png, parse_answer_key, read_marked_key)
from omr_grader.service import (LETTERS, batch_report, decode_image, grade_bytes, question_table, sample_files, unique_names)
from omr_grader.sheet import make_sheet, sheet_to_pdf_bytes

st.set_page_config(page_title="OMR Auto-Grader", page_icon=str(Path(__file__).resolve().parent / "omr_grader/camera/studio/brand-512.png"), layout="wide")

assets = Path(__file__).resolve().parent / "omr_grader"
art = base64.b64encode((assets / "camera/exam.svg").read_bytes()).decode("ascii")
css = (assets / "dashboard.css").read_text(encoding="utf8").replace("ARTWORK", art)
st.html(f"<style>{css}</style>")
brand = base64.b64encode((assets / "camera/studio/brand.svg").read_bytes()).decode("ascii")
st.html(f'<div class="app-brand"><img src="data:image/svg+xml;base64,{brand}" alt="" width="48" height="48"><div><span>OMR AUTO GRADER</span><strong>Make every mark count.</strong></div></div>')


def accessible_image(image, description):
    """Show a BGR result without relying on an unlabelled framework image."""
    payload = base64.b64encode(encode_png(image)).decode("ascii")
    label = escape(description, quote=True)
    st.html(f'<figure style="margin:0"><img src="data:image/png;base64,{payload}" '
            f'alt="{label}" style="max-width:100%;height:auto">'
            f'<figcaption>{label}</figcaption></figure>')


def stat(label, value, icon):
    return (f'<div class="stat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            f'<path d="{icon}"/></svg><div><small>{label}</small><b>{value}</b></div></div>')


# Both workspaces stay mounted so returning to the library retains uploads and reviews.
navigation = st.session_state.pop("workspace_navigation", None)
if navigation:
    st.session_state.workspace_mode = "Classic tools"
    st.session_state.classic_target = navigation
st.segmented_control("Workspace", ["Exam library", "Classic tools"], default="Exam library", key="workspace_mode")
classic_visible = st.session_state.workspace_mode == "Classic tools"
with st.sidebar.expander("Classic grading settings", expanded=classic_visible):
    # --------------------------------------------------------------------------- sidebar: exam setup
    st.title("Exam setup")
    preset = st.radio(
        "Sheet type",
        ["Sample sheet (5 × 5, from the project)", "Custom sheet", "Auto-detect layout"],
        help="Use a printed answer grid. The sample preset matches the bundled five-question template.",
    )
    auto = preset == "Auto-detect layout"
    if auto:
        questions, choices, default_key = None, None, ""
        st.caption("Use printed grids with or without borders. Hand-drawn grids are unsupported. Allow at least three rows per borderless column. Read down each column, then move right. Rows can have different option counts. Leave the key empty to inspect the layout.")
    elif preset.startswith("Sample"):
        questions, choices, default_key = 5, 5, "B, E, A, D, C"
        st.caption("5 questions · 5 choices (A–E)")
    else:
        questions = st.number_input("Number of questions", 1, 200, 20)
        choices = st.number_input("Choices per question", 2, 10, 4)
        default_key = ""
        st.caption("Count questions across all columns. Enter one key answer per question in reading order. Printing works without a key.")

    counts_text = None
    if preset == "Custom sheet" and st.checkbox("Vary options by question"):
        counts_text = st.text_area(
            "Options per question", value=", ".join([str(choices)] * questions),
            help="Set Choices per question to the maximum, then list each row's option count.",
            key=f"counts_{questions}_{choices}",
        )

    master = None
    master_id = ""
    reference_mode = auto and st.checkbox("Read key from a marked sheet")
    if reference_mode:
        reference = st.file_uploader("Teacher's answer sheet", type=["jpg", "jpeg", "png", "bmp", "webp"],
                                             key="reference")
        if reference:
            master_id = hashlib.sha256(reference.getbuffer()).hexdigest()
            try:
                if st.session_state.get("reference_id") != master_id:
                    st.session_state.reference_key = read_marked_key(decode_image(reference.getvalue()))
                    st.session_state.reference_id = master_id
                master = st.session_state.reference_key
                default_key = ", ".join("?" if a is None else LETTERS[a] if a < 26 else str(a+1)
                                        for a in master.answers)
                unresolved = [str(n) for n, a in enumerate(master.answers, 1) if a is None]
                if unresolved:
                    st.warning("Replace ? for questions " + ", ".join(unresolved))
                st.caption(f"Check the {len(master.answers)} detected answers before grading.")
            except ValueError as error:
                st.error(str(error))
        else:
            st.info("Upload the marked key first, then student photos.")
    if not master:
        st.session_state.pop("reference_key", None)
        st.session_state.pop("reference_id", None)

    key_text = st.text_area(
        "Answer key", value=default_key, height=90,
        help="Letters or numbers, e.g. B, E, A, D, C  or  BEADC  or  2 5 1 4 3",
        key=f"key_{preset}_{questions}_{choices}_{master_id}",
    )
    marks_correct = st.number_input("Marks per correct answer", 0.25, 100.0, 1.0, 0.25)
    negative = st.checkbox("Negative marking")
    marks_wrong = st.number_input("Marks deducted per wrong answer", 0.0, 100.0, 0.25, 0.25) if negative else 0.0
    with st.expander("Advanced"):
        ink_level = st.slider(
            "Ink brightness cutoff", 80, 200, 145, 5,
            help="Raise this to include pale pencil. Check any flagged erasures or smudges before using the score.",
        )
        sensitivity = st.slider(
            "Mark sensitivity", 0.15, 0.60, 0.35, 0.05,
            help="Lower values accept smaller marks. Raise to ignore stray smudges.",
        )

    layout = {} if auto else {"questions": questions, "choices": choices}
    print_error = None
    if counts_text is not None:
        try:
            counts = [int(n) for n in counts_text.replace(",", " ").split()]
            if len(counts) != questions or any(n < 2 or n > choices for n in counts):
                print_error = f"Enter {questions} option counts between 2 and {choices}."
            else:
                layout["expected_counts"] = counts
        except ValueError:
            print_error = "Use whole numbers separated by commas or spaces for the option counts."

    cfg, cfg_error = None, None
    if print_error:
        cfg_error = print_error
    elif reference_mode and master is None:
        cfg_error = "Upload a marked teacher sheet first."
    elif not auto and not key_text.strip():
        cfg_error = "Enter the answer key to start grading."
    else:
        try:
            key = parse_answer_key(key_text, choices)
            if master:
                if len(key) != len(master.counts) or any(a >= n for a, n in zip(key, master.counts)):
                    raise ValueError("Enter one valid answer for each row on the teacher sheet.")
                layout.update(expected_counts=master.counts, expected_grids=master.grid_sizes)
            cfg = OMRConfig(**layout, auto_detect=auto, answer_key=key, ink_level=ink_level,
                            marks_correct=float(marks_correct), marks_wrong=float(marks_wrong),
                            relative_fill=float(sensitivity))
            cfg.validate()
        except ValueError as e:
            cfg = None
            cfg_error = str(e)

    if cfg_error and (key_text.strip() or print_error):
        st.error(cfg_error)
    elif not auto and questions > MAX_RELIABLE_QUESTIONS:
        st.info("Long exams print in columns. Read each column from top to bottom, starting on the left.")

with st.container(key="exam_header", gap="small"):
    st.html('<div class="tag">GRADING DASHBOARD</div>')
    st.title("OMR Sheet Auto-Grader")
    st.write("Choose an exam from the library to edit keys, scan sheets or review results.")

from omr_grader.studio import classic_catalog, render_studio
signature = st.session_state.get("batch_signature")
report = st.session_state.get("report") if signature and signature[0][0] == repr(cfg) else None
catalog = classic_catalog(cfg, st.session_state.get("workspace_single"), report)
# CSS hides the inactive workspace; its widgets remain mounted to preserve session files.
st.html("<style>.st-key-" + ("workspace_studio" if classic_visible else "classic_tools,.st-key-exam_header") + "{display:none}</style>")
with st.container(key="workspace_studio"):
    st.caption("Keys and Studio results stay in this browser. Web scans are processed by this Streamlit server. Android and the installable browser edition process scans on the device.")
    render_studio(cfg, catalog, active=not classic_visible)

classic_area = st.container(key="classic_tools")
with classic_area:
    st.caption("Classic grading uses its original settings and review controls. Use Exam library above to return; uploaded files and confirmed reviews remain in this session.")
    cards = [stat("Questions", questions or (len(cfg.answer_key) if cfg else "Auto"), "M5 3h14v18H5zM9 8h6M9 12h6M9 16h3"),
             stat("Per correct", f"+{marks_correct:g}", "M8 12l3 3 5-6"),
             stat("Wrong penalty", f"{marks_wrong:g}", "M8 12h8")]
    st.markdown('<div class="stats">' + "".join(cards) + '</div>', unsafe_allow_html=True)
    labels = ["Grade one sheet", "Batch", "Print", "Guide"]
    default = "Batch" if st.session_state.get("classic_target") == "results" else "Grade one sheet"
    tab_single, tab_batch, tab_print, tab_how = st.tabs(labels, default=default)


def show_legend():
    st.markdown(
        '<div class="legend"><b>Feedback:</b>'
        '<span style="background:#00c800"></span>correct answer'
        '<span style="background:#e60000"></span>wrong answer given'
        '<span style="background:#ffdc00"></span>skipped (shows right answer)'
        '<span style="background:#ff8c00"></span>more than one mark</div>',
        unsafe_allow_html=True,
    )


def review_state(source_id, signature):
    """Reset decisions when the input photo, exam settings or file order changes."""
    key = f"{source_id}_reviews"
    if st.session_state.get(key, {}).get("signature") != signature:
        st.session_state[key] = {"signature": signature, "sheets": {}}
    return st.session_state[key]["sheets"]


def review_controls(result, reviews, source_id):
    pending = [q.number for q in result.questions if q.review_reason]
    if pending:
        st.warning("Check these questions before using the score: " + ", ".join(map(str, pending)))
    if reviews:
        st.caption("Teacher decisions included for questions " + ", ".join(map(str, sorted(reviews))))
    with st.expander("Review or correct an answer"):
        st.caption("Changes apply to this session and reset if you change the upload list or exam settings. Check the original photo. Confirm the marked options, or clear all options to confirm a blank.")
        st.image(result.stages["1 Original"], channels="BGR", width="stretch")
        numbers = pending + [q.number for q in result.questions if not q.review_reason]
        number = st.selectbox("Question", numbers, key=f"{source_id}_question")
        q = result.questions[number-1]
        choices = [LETTERS[i] if i < len(LETTERS) else str(i+1) for i in range(len(q.fills))]
        detected = ", ".join(choices[i] for i in q.detected) or "blank"
        st.caption(f"Detected answer — {detected}")
        picks = st.multiselect("Confirmed options", choices, default=[choices[i] for i in q.selected],
                               key=f"{source_id}_{number}_{q.reviewed}_options")
        confirm, undo = st.columns(2)
        if confirm.button("Confirm answer", key=f"{source_id}_confirm"):
            reviews[number] = sorted(choices.index(c) for c in picks)
            st.session_state.pop("batch_signature", None)
            st.rerun()
        if undo.button("Restore detection", disabled=not q.reviewed, key=f"{source_id}_undo"):
            reviews.pop(number, None)
            st.session_state.pop("batch_signature", None)
            st.rerun()


def show_result(res, label: str, reviews, source_id):
    if res.option_counts and (auto or len(res.grid_sizes) > 1 or cfg.expected_counts):
        counts = res.option_counts
        options = f"{counts[0]} per question" if len(set(counts)) == 1 else ", ".join(map(str, counts))
        st.write(f"Detected **{len(counts)} questions**. Options in row order: {options}")
        if len(res.grid_sizes) > 1:
            st.caption("Questions per grid in reading order — " + " · ".join(map(str, res.grid_sizes)))
        if max(res.grid_sizes) > MAX_RELIABLE_QUESTIONS:
            st.warning("Check the detected rows carefully. Dense phone photos can merge adjacent bubbles.")
        if not res.ok and res.stages:
            accessible_image(list(res.stages.values())[-1], "Detected bubbles and grid order; inspect the detected row counts above.")
        if not cfg.answer_key:
            st.info("Enter the answer key in Exam setup to grade this sheet.")
            return
    if not res.ok:
        st.error(res.error)
        if res.stages and not res.option_counts:
            with st.expander("What the grader saw"):
                accessible_image(res.stages["1 Original"], "Original uploaded sheet for checking the read error.")
        return
    c1, c2, c3, c4, c5 = st.columns(5)
    c1.metric("Marks", f"{res.marks:g} / {res.total_marks:g}")
    c2.metric("Percentage", f"{res.percentage:g}%")
    c3.metric("Grade", res.grade, res.remark, delta_color="off")
    c4.metric("Correct / Wrong", f"{res.correct} / {res.wrong}")
    c5.metric("Skipped / Multiple", f"{res.skipped} / {res.multiple}")
    review_controls(res, reviews, source_id)
    left, right = st.columns([3, 2])
    with left:
        accessible_image(res.annotated, "Graded sheet with marked answers. Exact answers and results are available in the question table.")
        show_legend()
    with right:
        df = question_table(res)
        df["Mark confidence"] = [q.confidence for q in res.questions]
        st.dataframe(
            df.style.apply(lambda r: [""] * len(r) if r["Result"] == "Correct" else ["background-color: rgba(230,0,0,0.12)"] * len(r), axis=1),
            hide_index=True, width="stretch", height=min(60 + 35 * len(df), 520),
        )
        st.download_button("⬇ Graded image (PNG)", encode_png(res.annotated), f"{label}_graded.png", "image/png", key=f"{source_id}_png")
        st.download_button("⬇ Question table (CSV)", df.to_csv(index=False), f"{label}_questions.csv", "text/csv", key=f"{source_id}_csv")
    with st.expander("Pipeline stages (what the grader did)"):
        names = list(res.stages)
        cols = st.columns(4)
        for i, n in enumerate(names):
            with cols[i % 4]:
                accessible_image(res.stages[n], "Grading pipeline image: " + n)


# --------------------------------------------------------------------------- single sheet
with classic_area, tab_single:
    if cfg is None:
        st.info(cfg_error)
    else:
        source = st.radio("Image source", ["Upload a file", "Guided camera", "Use the camera", "Try a project sample"], horizontal=True)
        data, label = None, "sheet"
        if source == "Upload a file":
            up = st.file_uploader("Photo or scan of the OMR sheet", type=["jpg", "jpeg", "png", "bmp", "webp"])
            if up:
                data, label = up.getvalue(), up.name.rsplit(".", 1)[0]
        elif source == "Guided camera":
            data, label = guided_camera(), "guided"
        elif source == "Use the camera":
            cam = st.camera_input("Hold the whole sheet in view, flat and well lit")
            if cam:
                data, label = cam.getvalue(), "camera"
        else:
            samples = sample_files()
            if not auto and not preset.startswith("Sample"):
                st.info("The project samples are 5 × 5 sheets. Switch the sidebar to the sample preset to use them.")
            elif samples:
                pick = st.selectbox("Sample", list(samples))
                data, label = samples[pick].read_bytes(), pick
        if data:
            with st.spinner("Grading..."):
                digest = hashlib.sha256(data + repr(cfg).encode()).hexdigest()
                single_reviews = review_state("single", digest).setdefault(0, {})
                res = grade_bytes(data, cfg, reviews=single_reviews)
            if res.ok:
                st.session_state.workspace_single = dict(id="single", name=label, roll="", score=res.marks,
                    total=res.total_marks, percent=res.percentage, review=any(q.review_reason for q in res.questions), config=repr(cfg))
            else:
                st.session_state.pop("workspace_single", None)
            show_result(res, label, single_reviews, f"single_{digest}")

# --------------------------------------------------------------------------- batch
with classic_area, tab_batch:
    if auto and cfg and not cfg.answer_key:
        st.info("Enter the answer key before batch grading.")
    elif cfg is None:
        st.info(cfg_error)
    else:
        files = st.file_uploader("Upload all the sheets for this exam", type=["jpg", "jpeg", "png", "bmp", "webp"],
                                 accept_multiple_files=True, key="batch")
        if files:
            compact = st.checkbox("Smaller ZIP with JPEG images", value=len(files) > 10,
                                  help="Use JPEG for the batch photos. Individual downloads are always PNG.")
            names = unique_names(f.name for f in files)
            # Keep only the current user's latest report. Never share student uploads
            # through a process-wide cache or retain all intermediate photos.
            signature = (repr(cfg), tuple((name, hashlib.sha256(f.getbuffer()).digest())
                                          for name, f in zip(names, files)))
            decisions = review_state("batch", signature)
            if st.session_state.get("batch_signature") != (signature, compact):
                bar = st.progress(0.0, text="Grading...")

                def graded_files():
                    for i, (name, f) in enumerate(zip(names, files), 1):
                        yield name, grade_bytes(f.getvalue(), cfg, reviews=decisions.get(name), include_stages=False)
                        bar.progress(i / len(files), text=f"Graded {i} of {len(files)}")

                st.session_state.report = batch_report(graded_files(), compact=compact)
                st.session_state.batch_signature = (signature, compact)
                bar.empty()
            report = st.session_state.report
            df = report.table
            graded = df[df["Status"] == "Graded"]
            m1, m2, m3, m4 = st.columns(4)
            m1.metric("Sheets", len(df))
            m2.metric("Graded", len(graded))
            m3.metric("Average %", f"{graded['Percentage'].mean():.1f}" if len(graded) else "-")
            m4.metric("Need review", int(df["Needs review"].sum()))
            view = st.segmented_control("Filter sheets", ["All", "Needs review", "Unreadable"],
                                        default="All", key="batch_filter")
            visible = df
            if view == "Needs review":
                visible = df[df["Needs review"]]
            elif view == "Unreadable":
                visible = df[df["Status"] != "Graded"]
            if visible.empty:
                st.info("No sheets match this filter.")
            else:
                st.dataframe(visible, hide_index=True, width="stretch")
            st.caption("Filters apply to the table and sheet inspection. Totals and downloads include the full batch.")
            d1, d2 = st.columns(2)
            d1.download_button("⬇ Results (CSV)", df.to_csv(index=False), "omr_results.csv", "text/csv")
            d2.download_button("⬇ Results + graded images (ZIP)", report.archive, "omr_graded.zip", "application/zip")
            if len(graded):
                with st.expander("Class performance by question"):
                    st.caption("Includes all graded sheets, even those awaiting review. Unreadable sheets are excluded.")
                    analysis = report.questions.sort_values(["Correct %", "Question"])
                    st.dataframe(analysis, hide_index=True, width="stretch",
                                 column_config={"Correct %": st.column_config.ProgressColumn(
                                     "Correct %", min_value=0., max_value=100., format="%.1f%%")})
                    st.download_button("Download question analysis", analysis.to_csv(index=False),
                                       "question_analysis.csv", "text/csv")
                grades = graded["Grade"].value_counts().reindex([g for _, g, _ in GRADE_BANDS], fill_value=0)
                st.vega_lite_chart(
                    pd.DataFrame({"Grade": grades.index, "Sheets": grades.values}),
                    {"mark": {"type": "bar", "color": "#5847dc", "cornerRadiusEnd": 5}, "height": 210, "encoding": {
                        "x": {"field": "Grade", "type": "ordinal", "sort": list(grades.index)},
                        "y": {"field": "Sheets", "type": "quantitative", "axis": {"tickMinStep": 1}},
                        "tooltip": [{"field": "Grade"}, {"field": "Sheets", "type": "quantitative"}],
                    }}, width="stretch",
                )
            if not visible.empty:
                pick = st.selectbox("Inspect a sheet", visible["File"].tolist())
                selected = files[names.index(pick)]
                sheet_reviews = decisions.setdefault(pick, {})
                identifier = hashlib.sha256(repr((signature, pick)).encode()).hexdigest()
                show_result(grade_bytes(selected.getvalue(), cfg, reviews=sheet_reviews),
                            pick.rsplit(".", 1)[0], sheet_reviews, f"batch_{identifier}")
        else:
            st.session_state.pop("batch_reviews", None)
            st.session_state.pop("report", None)
            st.session_state.pop("batch_signature", None)

# --------------------------------------------------------------------------- printable sheet
with classic_area, tab_print:
    if auto:
        st.info("Choose Custom sheet to design a printable exam with uniform or mixed options.")
    elif print_error:
        st.info(print_error)
    else:
        st.write(f"A blank sheet with **{questions} questions and up to {choices} choices**, laid out for this grader. "
                 "Print at 100% on A4, have students fill the bubbles fully, then photograph or scan the sheet.")
        title = st.text_input("Sheet title", "MULTIPLE CHOICE")
        borderless = questions >= 3 and st.checkbox(
            "Print without answer grid borders", key="print_borderless",
            help="Keep the page margins when printing. Scans and photos work with either style.",
        )
        sheet = make_sheet(questions, choices, title=title, option_counts=layout.get("expected_counts"),
                           bordered=not borderless)
        st.image(cv2.cvtColor(sheet, cv2.COLOR_BGR2RGB), width=420)
        p1, p2 = st.columns(2)
        p1.download_button("⬇ Printable PDF", sheet_to_pdf_bytes(sheet), "omr_sheet.pdf", "application/pdf")
        p2.download_button("⬇ PNG image", encode_png(sheet), "omr_sheet.png", "image/png")

# --------------------------------------------------------------------------- how it works
with classic_area, tab_how:
    st.subheader("Try a 100-question exam")
    st.write("Download and unzip a teacher key, a blank template, and three practice sheets with mixed options.")
    unframed_demo = st.checkbox("Use borderless practice sheets", key="demo_borderless")
    st.download_button("Download practice exam", lambda: classroom_example(bordered=not unframed_demo),
                       "borderless_practice.zip" if unframed_demo else "practice_exam.zip", "application/zip")
    st.markdown(
        """
**How grading works**

1. **Preprocess** the image to identify edges and correct perspective.
2. **Find grids** using printed borders or repeated rows of evenly spaced bubbles. Read each grid from top to bottom,
   then moves right. Stacked bands are processed in page order.
3. **Flatten**: a four-point perspective transform gives a top-down view, even for tilted photos.
4. **Even out the lighting**: the paper brightness is divided out so shadows and gradients disappear.
5. **Read the bubbles**: the inside of each bubble is measured, so the printed outline never counts as a mark.
6. **Grade**: correct / wrong / skipped / multiple marks, optional negative marking, percentage and grade band.
7. **Show it**: colour feedback is warped back onto your original photo, and the score is written in the GRADE box.
        """
    )
    st.table(pd.DataFrame([{"Score": f">= {lo}%" if lo else "< 40%", "Grade": g, "Remark": r} for lo, g, r in GRADE_BANDS]))
    st.markdown(
        """
**For best results**: keep the whole sheet in frame, flat, with even light and no heavy shadow across the grid.
For borderless sheets, use at least three rows per column with similar bubble sizes and clear gaps between columns.
Fill bubbles fully. A question with two marks is flagged and scored as wrong (minus the negative mark, if enabled).
        """
    )

st.divider()
st.caption(f"OMR Auto-Grader v{__version__}")
