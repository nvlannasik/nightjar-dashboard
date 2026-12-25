import { describe, expect, it } from "vitest";
import { ns, shop, wl } from "../../test/cluster";
import { bareServices, reachedAt, saysTheSame } from "./reach";

const svc = (name: string, ports: string[], serves: string[]) => ({ name, type: "ClusterIP", ports, serves });

describe("where a workload is reached", () => {
  it("the address, then the Service with its ports, one line each", () => {
    expect(reachedAt(shop, shop.workloads[0]!)).toEqual([{ text: "shop.example", href: "https://shop.example/" }, { text: "Service storefront, 80/TCP" }]);
    expect(reachedAt(shop, shop.workloads[2]!)).toEqual([{ text: "Service orders-api, 8080/TCP" }]);
  });
  it("a workload no Service serves has no line, and a Service with no port says so", () => {
    expect(reachedAt(shop, shop.workloads[3]!)).toEqual([]);
    const n = ns("a", [wl("x", 1, 1, "i:1")], [svc("x", [], ["x"])]);
    expect(reachedAt(n, n.workloads[0]!)).toEqual([{ text: "Service x, no port" }]);
  });
  it("an address for a wildcard host is 'any host'", () => {
    const n = ns("a", [wl("x", 1, 1, "i:1")], [svc("x", ["80/TCP"], ["x"])], [{ name: "i", hosts: ["*"], backends: [{ host: "*", service: "x" }] }]);
    expect(reachedAt(n, n.workloads[0]!)[0]).toEqual({ text: "any host" });
  });
});

describe("Services with no workload", () => {
  it("are listed with their ports and the addresses that lead to them; none when every Service has one", () => {
    expect(bareServices(shop)).toEqual([]);
    const n = ns("pg", [], [svc("pg-rw", ["5432/TCP"], []), svc("pg-ro", ["5432/TCP"], [])], [{ name: "i", hosts: ["db.example"], backends: [{ host: "db.example", service: "pg-ro" }] }]);
    expect(bareServices(n)).toEqual(["pg-rw (5432/TCP)", "pg-ro (5432/TCP, reached at db.example)"]);
  });
});

describe("what the sentence under a lost map points at", () => {
  it("a table when there are workloads, else the line of Services", () => {
    expect(saysTheSame(shop)).toBe("The table below says the same.");
    expect(saysTheSame(ns("pg", [], [svc("pg-rw", ["5432/TCP"], [])]))).toBe("The line below says the same.");
  });
});
