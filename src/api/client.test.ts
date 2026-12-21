import { describe, expect, it } from "vitest";
import { api } from "./client";
import { queryClient } from "./queryClient";
import { ME_KEY } from "./client";
import { meOf, mockApi, json } from "../test/harness";

describe("api client", () => {
  it("adds the CSRF header on writes", async () => {
    const seen = mockApi({
      "GET /users": () => json(200, { items: [] }),
      "POST /auth/logout": () => json(204),
    });
    queryClient.clear();
    queryClient.setQueryData(ME_KEY, meOf());
    await api.GET("/users");
    await api.POST("/auth/logout");
    expect(seen[0]?.headers.get("X-CSRF-Token")).toBeNull();
    expect(seen[1]?.headers.get("X-CSRF-Token")).toBe("csrf-1");
  });
});
