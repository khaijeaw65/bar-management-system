import { File } from 'expo-file-system';

/** Delete every temp slip file even if an earlier delete fails; never persist or log a slip path. */
export function discardSlipFiles(uris: readonly (string | null | undefined)[]): void {
  let failure: unknown = null;
  for (const uri of uris) {
    if (!uri) continue;
    try {
      new File(uri).delete();
    } catch (error) {
      if (failure === null) failure = error;
    }
  }
  if (failure !== null) throw failure;
}
