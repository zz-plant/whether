export function signRequest(request: {
  method: string;
  host: string;
  path: string;
  body?: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  now?: Date;
}): { authorization: string; "x-amz-content-sha256": string; "x-amz-date": string };
