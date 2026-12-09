const { withAppBuildGradle } = require('@expo/config-plugins');

/**
 * Expo Config Plugin that injects environment-driven Android release signing
 * and optional CI versionCode during `expo prebuild`, keeping keystores and
 * passwords out of committed files.
 */
function withAndroidReleaseSigning(config) {
  if (process.env.ANDROID_VERSION_CODE && config.android) {
    const parsedCode = parseInt(process.env.ANDROID_VERSION_CODE, 10);
    const parsedOffset = parseInt(process.env.ANDROID_VERSION_CODE_OFFSET || '0', 10);
    const offset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;
    if (Number.isFinite(parsedCode) && parsedCode > 0) {
      config.android.versionCode = parsedCode + offset;
    }
  }

  return withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      return modConfig;
    }

    let src = modConfig.modResults.contents;

    if (!src.includes('ANDROID_KEYSTORE_FILE')) {
      src = src.replace(
        /(signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\n\s*\})/,
        `$1
        release {
            def ksFile = System.getenv("ANDROID_KEYSTORE_FILE")
            if (ksFile != null && !ksFile.trim().isEmpty()) {
                storeFile file(ksFile)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }`
      );

      src = src.replace(
        /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
        `$1signingConfig (System.getenv("ANDROID_KEYSTORE_FILE") != null ? signingConfigs.release : signingConfigs.debug)`
      );
    }

    modConfig.modResults.contents = src;
    return modConfig;
  });
}

module.exports = withAndroidReleaseSigning;
