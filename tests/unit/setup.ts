import { vi } from "vitest";

// `server-only` throws outside a React Server environment; unit tests exercise server code directly.
vi.mock("server-only", () => ({}));
