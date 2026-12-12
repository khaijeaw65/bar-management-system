/** `RestockRequestService.requestRestock` input (BRIEF-128 P-3): distinct item ids + the request note; also the insert shape. */
export interface IRestockRequestInput {
  itemIds: readonly string[];
  note: string;
}

/** Both lists in the input's `itemIds` order. */
export interface IRestockRequestResult {
  requested: string[];
  alreadyRequested: string[];
}

