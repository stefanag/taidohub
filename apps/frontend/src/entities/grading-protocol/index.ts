export type {
  GradingProtocol,
  GradingProtocolsResponse,
  ProtocolMark,
  ProtocolScore,
} from '@repo/contracts/grading-protocols';

export {
  approveGradingProtocol,
  clearCheckpoint,
  getGradingProtocols,
  lockGradingProtocol,
  markCheckpoint,
  setProtocolForm,
  startGradingProtocol,
  updateGradingProtocol,
} from './api/grading-protocols.api.js';
export {
  gradingProtocolKeys,
  useApproveGradingProtocol,
  useGradingProtocolsQuery,
  useLockGradingProtocol,
  useMarkCheckpoint,
  usePendingChanges,
  usePendingProtocolChanges,
  useResendRejected,
  useSetProtocolForm,
  useStartGradingProtocol,
  useUpdateGradingProtocol,
} from './lib/hooks.js';
export {
  applyChange,
  protocolChangeKeys,
  reapplyWaitingChanges,
  registerProtocolChanges,
  type ProtocolChange,
} from './lib/changes.js';
export {
  forgetRejected,
  recordRejected,
  rejectedError,
  removeRejected,
  useRejectedChanges,
  type RejectedChange,
} from './lib/rejected.js';
