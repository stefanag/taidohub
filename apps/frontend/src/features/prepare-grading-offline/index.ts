/**
 * Public API for `features/prepare-grading-offline`: keeps a grading an
 * examiner records on the device for use without a network.
 */
export { canPrepare, gradingKeptId, prepareGrading } from './model/prepare.js';
export { OfflineReadiness } from './ui/OfflineReadiness.js';
