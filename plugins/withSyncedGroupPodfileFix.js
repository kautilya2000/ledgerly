/**
 * Expo config plugin: keep `pod install` working with Expo inline modules.
 *
 * `experiments.inlineModules` (used for the Siri App Intents in app-intents/)
 * adds a PBXFileSystemSynchronizedRootGroup with a `name` attribute to the
 * Xcode project. CocoaPods' Xcodeproj gem (1.28.1, the latest at the time of
 * writing) doesn't know that attribute and aborts with
 *   "Xcodeproj doesn't know about the following attributes {"name" => …}".
 *
 * Expo's own prebuild runs `pod install` *before* adding the group, so the
 * first install succeeds — but any later `pod install` (adding a native
 * package, `expo run:ios` after a dependency change) fails. This adds a few
 * lines at the top of the Podfile that strip the purely cosmetic `name`
 * (Xcode falls back to the folder path as the label) before CocoaPods opens
 * the project. Remove this plugin once Xcodeproj supports the attribute.
 */
const { withPodfile } = require('expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

const RUBY = `
# CocoaPods' Xcodeproj rejects the \`name\` attribute Expo inline modules write on
# PBXFileSystemSynchronizedRootGroup entries; strip it before the project is opened.
Dir.glob(File.join(File.expand_path(File.dirname(__FILE__)), '*.xcodeproj', 'project.pbxproj')).each do |pbxproj|
  contents = File.read(pbxproj)
  fixed = contents.gsub(%r{(/\\* Begin PBXFileSystemSynchronizedRootGroup section \\*/)(.*?)(/\\* End PBXFileSystemSynchronizedRootGroup section \\*/)}m) do
    head, body, tail = Regexp.last_match(1), Regexp.last_match(2), Regexp.last_match(3)
    head + body.gsub(/^[ \\t]*name = [^;]+;\\n/, '') + tail
  end
  File.write(pbxproj, fixed) if fixed != contents
end
`;

module.exports = function withSyncedGroupPodfileFix(config) {
  return withPodfile(config, (cfg) => {
    const merged = mergeContents({
      tag: 'ledgerly-synced-group-fix',
      src: cfg.modResults.contents,
      newSrc: RUBY,
      // Top of the Podfile, before `prepare_react_native_project!` / target blocks run.
      anchor: /^require /m,
      offset: 0,
      comment: '#',
    });
    cfg.modResults.contents = merged.contents;
    return cfg;
  });
};
