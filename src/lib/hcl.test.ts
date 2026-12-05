import { describe, expect, it } from "vitest";

import { attr, block, heredoc, num, object, print, quote, ref, str, toIdentifier } from "@/lib/hcl";

describe("quote", () => {
  it("escapes quotes, backslashes, control characters and template sequences", () => {
    expect(quote('a"b\\c\nd\te\u0001')).toBe('"a\\"b\\\\c\\nd\\te\\u0001"');
    expect(quote("${var.x} %{if}")).toBe('"$${var.x} %%{if}"');
  });
});

describe("print", () => {
  it("aligns the = signs of one group and starts a new group after a multi-line value", () => {
    const out = print([
      block(
        "resource",
        ["a", "b"],
        [
          attr("name", str("x")),
          attr("environment_id", ref("dokploy_project.main.production_environment_id")),
          attr("docker", object([attr("image", str("nginx"))])),
          attr("port", num(80)),
        ],
      ),
    ]);
    expect(out).toBe(
      [
        'resource "a" "b" {',
        '  name           = "x"',
        "  environment_id = dokploy_project.main.production_environment_id",
        "  docker = {",
        '    image = "nginx"',
        "  }",
        "  port = 80",
        "}",
        "",
      ].join("\n"),
    );
  });

  it("keeps a heredoc in the group, escapes its templates and picks a free marker", () => {
    const out = print([
      attr("a", str("x")),
      attr("env", heredoc("A=${b}\nEOT")),
      attr("bb", num(1)),
    ]);
    expect(out).toBe(
      ['a   = "x"', "env = <<-EOT2", "  A=$${b}", "  EOT", "EOT2", "bb  = 1", ""].join("\n"),
    );
  });

  it("separates blocks with one blank line", () => {
    const out = print([block("a", [], [attr("x", num(1))]), block("b", [], [attr("y", num(2))])]);
    expect(out).toBe("a {\n  x = 1\n}\n\nb {\n  y = 2\n}\n");
  });

  it("rejects a reference that is not a traversal", () => {
    expect(() => ref("var.x; rm -rf")).toThrow();
  });
});

describe("toIdentifier", () => {
  it("converts free text to a Terraform name", () => {
    expect(toIdentifier("My App.v2", "app")).toBe("my_app_v2");
    expect(toIdentifier("2fa", "app")).toBe("app_2fa");
    expect(toIdentifier("---", "app")).toBe("app");
  });
});
