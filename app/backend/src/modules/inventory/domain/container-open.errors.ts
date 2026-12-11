/** The same clientKey raced on two items: container_open_client_key_key fired (BRIEF-094 P-1, NEST-52). */
export class ContainerOpenKeyTakenError extends Error {
  public constructor(public readonly clientKey: string) {
    super(`container_open client key ${clientKey} already used`);
  }
}
