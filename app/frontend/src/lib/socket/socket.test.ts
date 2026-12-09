import { afterEach, expect, test, vi } from "vitest";

const ioMock = vi.fn(() => ({ on: vi.fn() }));
vi.mock("socket.io-client", () => ({ io: ioMock }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  ioMock.mockClear();
});

test("staff socket follows NEXT_PUBLIC_API_URL, even when the page is on localhost", async () => {
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:8081/api");
  const { getStaffSocket } = await import("./socket");
  getStaffSocket();
  expect(ioMock).toHaveBeenCalledWith("http://localhost:8081/staff", { withCredentials: true });
});
