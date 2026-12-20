// Private staging adapter contract. No HTTP endpoint, git writes, or deploy operation.
// Pass facts read independently from authenticated GitHub and Sites APIs, never untrusted webhook/artifact fields.
export function planPromotion(receipt,observed,previous){
 if(receipt.source!=='EUTONOS/RECURSE'||receipt.mode!=='review-only'||receipt.ref!=='refs/heads/main'||!Array.isArray(receipt.files))return 'reject'
 if(observed.repository!==receipt.source||observed.ref!==receipt.ref||observed.workflowPath!=='.github/workflows/release-candidate.yml'||observed.conclusion!=='success'||observed.artifactVerified!==true||!observed.reviewedNoBypass||!observed.allowedActionsVerified||!observed.completeDelta)return 'reject'
 if(receipt.head!==observed.gitHubHead||receipt.head!==observed.runHead||receipt.base!==previous.publicHead)return 'stale-or-missing-range'
 if(previous.siteCommit!==observed.siteCommit||observed.targetSite!==previous.siteID||observed.hasDeploymentInFlight)return 'hold'
 if(observed.alreadyStaged)return 'duplicate'
 return 'stage-for-private-review'
}
export function recordPromotion(previous,receipt,observed){
 if(!observed?.approved||!observed.sourceCorrespondenceReviewed||!observed.privateTestsPassed||!observed.receiptID||observed.siteID!==previous.siteID||observed.priorSiteCommit!==previous.siteCommit||observed.publishedSource!==observed.reviewedSiteCommit||!observed.smokePassed||!observed.deploymentSucceeded)return previous
 if(!/^[0-9a-f]{40}$/.test(observed.reviewedSiteCommit)||!/^([a-f0-9]){40}$/.test(receipt.head))return previous
 return {siteID:previous.siteID,publicHead:receipt.head,siteCommit:observed.reviewedSiteCommit,previousSiteCommit:previous.siteCommit,receiptID:observed.receiptID}
}
