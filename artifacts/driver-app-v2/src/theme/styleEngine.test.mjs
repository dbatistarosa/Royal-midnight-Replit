import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = JSON.parse(read("../../package.json"));

// NativeWind keeps every compiled style inside react-native-css-interop. With
// two copies installed, the styles load into one and the screens read the
// other, so the whole app renders as unstyled black text (Android build 32).
test("the APK build installs a single copy of the style engine", () => {
  const { packages } = JSON.parse(read("../../package-lock.json"));
  const copies = Object.keys(packages).filter((path) => path.endsWith("node_modules/react-native-css-interop"));
  assert.deepEqual(copies, ["node_modules/react-native-css-interop"]);
  assert.equal(
    packages["node_modules/nativewind"].dependencies["react-native-css-interop"],
    app.dependencies["react-native-css-interop"],
  );
});

test("CI checks the same NativeWind and style engine as the APK build", () => {
  const { packages } = JSON.parse(read("../../package-lock.json"));
  const workspace = read("../../../../pnpm-lock.yaml");
  const importer = workspace.split("\n  artifacts/driver-app-v2:\n")[1].split(/\n {2}\S/)[0];
  for (const name of ["nativewind", "react-native-css-interop"]) {
    const version = importer.match(new RegExp(`\\n {6}${name}:\\n {8}specifier: .*\\n {8}version: ([\\d.]+)`))?.[1];
    assert.equal(version, packages[`node_modules/${name}`].version, name);
  }
});

test("no screen passes a style function, which the style engine turns into an empty style", () => {
  const offenders = ["app", "src"].flatMap((dir) =>
    readdirSync(new URL(`../../${dir}/`, import.meta.url), { recursive: true })
      .filter((file) => file.endsWith(".tsx") && /[sS]tyle=\{\s*(\([^)]*\)|\w+)\s*=>/.test(read(`../../${dir}/${file}`)))
      .map((file) => `${dir}/${file}`),
  );
  assert.deepEqual(offenders, []);
});
