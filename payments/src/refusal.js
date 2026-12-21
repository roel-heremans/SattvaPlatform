/** Something the service will not do. `name` goes to the page, which has a message for it. */
export class Refusal extends Error {
  constructor(status, name) {
    super(name);
    this.name = name;
    this.status = status;
  }
}
