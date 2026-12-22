Pod::Spec.new do |s|
  s.name           = 'ProcessStart'
  s.version        = '1.0.0'
  s.summary        = 'Says how long ago the process of the app was started'
  s.description    = 'The self-check screen of the test builds times the start of the app with it'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
