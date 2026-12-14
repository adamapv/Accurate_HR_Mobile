// Puts the app's Siri shortcuts (plugins/siri/AppShortcuts.swift) into the iPhone app's own target, where iOS looks for them, with the scheme this build's
// links use. Also gives Siri the app's name as it is said aloud. Used by app.config.js only in a build that asks for it.
const fs = require('fs');
const path = require('path');
const { withXcodeProject, withInfoPlist, IOSConfig } = require('expo/config-plugins');

const FILE = 'AppShortcuts.swift';

module.exports = function withSiriShortcuts(config, { scheme, spoken = [] }) {
  config = withInfoPlist(config, c => { if (spoken.length) c.modResults.INAlternativeAppNames = spoken.map(name => ({ INAlternativeAppName: name })); return c; });
  return withXcodeProject(config, c => {
    const root = c.modRequest.platformProjectRoot, name = c.modRequest.projectName;
    const swift = fs.readFileSync(path.join(__dirname, 'siri', FILE), 'utf8').replace('__SCHEME__', scheme);
    fs.writeFileSync(path.join(root, name, FILE), swift);
    const filepath = `${name}/${FILE}`;
    if (!c.modResults.hasFile(filepath)) c.modResults = IOSConfig.XcodeUtils.addBuildSourceFileToGroup({ filepath, groupName: name, project: c.modResults });
    return c;
  });
};
