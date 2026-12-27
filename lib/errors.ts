/** An error whose message is written for the person using the app. */
export class UserError extends Error {
  // Written out in full, so that Node can run this file as it is for the scripts.
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
