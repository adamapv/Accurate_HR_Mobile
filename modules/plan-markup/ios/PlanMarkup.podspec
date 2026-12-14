# The app's own small iPhone module: Apple's markup screen (Quick Look) on a copy of a file. See PlanMarkupModule.swift and src/lib/markup.ts.
Pod::Spec.new do |s|
  s.name           = 'PlanMarkup'
  s.version        = '1.0.0'
  s.summary        = 'Mark up a copy of a file with the iPhone’s own tools'
  s.description    = 'Opens a PDF or picture in Quick Look with markup on, and hands back the marked-up copy.'
  s.license        = 'UNLICENSED'
  s.author         = 'AccurateHR'
  s.homepage       = 'https://github.com/adamapv/Accurate_HR_Mobile'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/adamapv/Accurate_HR_Mobile.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'QuickLook'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
