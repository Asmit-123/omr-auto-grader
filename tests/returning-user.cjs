// Grading/storage regressions exercise returning-user flows. The first-use guide
// is verified separately by guide-browser.cjs without setting this preference.
module.exports=async context=>context.addInitScript(()=>localStorage.setItem("omr.studio.guide.v1","done"));
