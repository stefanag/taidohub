import { httpClient } from './httpClient.js';

/**
 * Uploads a file to the endpoint of what it belongs to (for example
 * `PUT /api/ranks/:id/image`): the request body is the file itself, sent as
 * its own type, with its name URL-encoded in `X-File-Name`. Returns the
 * endpoint's JSON response, for the caller to parse with its contract.
 *
 * Check the file first with `checkFileForPurpose` from
 * `@repo/contracts/files`; the backend checks it again.
 */
export function uploadFile(
  path: string,
  file: File,
  method: 'PUT' | 'POST' = 'PUT',
): Promise<unknown> {
  return httpClient(path, {
    method,
    rawBody: file,
    headers: {
      'Content-Type': file.type,
      Accept: 'application/json',
      'X-File-Name': encodeURIComponent(file.name),
    },
  });
}
