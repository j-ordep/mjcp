import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mountScreen } from "./screenTestHelpers";

const React = require("react");
const { renderToString } = require("react-dom/server");
const selectRequire = createRequire(require.resolve("@rn-primitives/select"));
const RadixSelect = selectRequire("@radix-ui/react-select");

function mountValue(platform: "web" | "ios" | "android") {
  return mountScreen(
    "src/components/ui/select.tsx",
    {
      "@rn-primitives/select": {
        Value: "PrimitiveValue",
        useRootContext: () => ({ value: { value: "one", label: "Louvor" } }),
      },
      "react-native": { Platform: { OS: platform } },
      "react-native-reanimated": {},
      "react-native-screens": {},
    },
    {},
    {
      navigation: undefined,
      numberOfLines: 1,
      ellipsizeMode: "tail",
      placeholder: "Selecione o ministério",
      className: "min-w-0 flex-1",
    },
    "SelectValue",
  );
}

test("web select value renders through real Radix and React DOM without native prop warnings", async () => {
  const view = mountValue("web");
  await view.flush();
  const valueProps = view.findAll("PrimitiveValue")[0].props;
  const errors = mock.method(console, "error", () => {});
  try {
    for (const value of ["", "one"]) {
      const html = renderToString(
        React.createElement(
          RadixSelect.Root,
          { value },
          React.createElement(
            RadixSelect.Trigger,
            null,
            React.createElement(RadixSelect.Value, valueProps, "Louvor"),
          ),
        ),
      );
      assert.doesNotMatch(html, /numberoflines|ellipsizemode/i);
    }
    assert.equal(errors.mock.calls.length, 0);
    assert.match(valueProps.className, /line-clamp-1/);
    assert.match(valueProps.className, /min-w-0 flex-1/);
  } finally {
    errors.mock.restore();
    view.cleanup();
  }
});

test("native select values preserve line limit, ellipsis and placeholder on both platforms", async () => {
  for (const platform of ["ios", "android"] as const) {
    const view = mountValue(platform);
    await view.flush();
    const props = view.findAll("PrimitiveValue")[0].props;
    assert.equal(props.numberOfLines, 1);
    assert.equal(props.ellipsizeMode, "tail");
    assert.equal(props.placeholder, "Selecione o ministério");
    view.cleanup();
  }
});
