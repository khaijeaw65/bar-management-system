/** A delete request: the target row, the PIN typed in, and who is asking. */
export interface IFinanceDelete {
  id: string;
  pin: string;
  callerId: string;
}

/** The staff member whose PIN allowed a delete, and when it was allowed. */
export interface IFinanceApproval {
  approvedBy: string;
  approvedAt: Date;
}
