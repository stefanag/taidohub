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
  usePendingMarks,
  useSetProtocolForm,
  useStartGradingProtocol,
  useUpdateGradingProtocol,
} from './lib/hooks.js';
