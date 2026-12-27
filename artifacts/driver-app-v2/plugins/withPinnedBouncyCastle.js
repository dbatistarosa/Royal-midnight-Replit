const { withProjectBuildGradle } = require("expo/config-plugins");

// expo-updates depends on bcutil 1.81, which asks for bcprov "[1.81,1.82)".
// A range makes Gradle list the versions on Maven Central in every build, and
// that request is rate limited (HTTP 429) on EAS, which fails the build.
// Pinning the only version in the range removes the request. Drop this plugin
// if expo-updates moves to another Bouncy Castle version.
const PIN = `
allprojects {
  configurations.all {
    resolutionStrategy { force 'org.bouncycastle:bcprov-jdk15to18:1.81' }
  }
}
`;

module.exports = (config) =>
  withProjectBuildGradle(config, (mod) => {
    if (mod.modResults.language !== "groovy") {
      throw new Error("withPinnedBouncyCastle expects a Groovy build.gradle");
    }
    if (!mod.modResults.contents.includes("bcprov-jdk15to18")) {
      mod.modResults.contents += PIN;
    }
    return mod;
  });
