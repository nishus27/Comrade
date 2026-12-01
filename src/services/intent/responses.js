/** Spoken and displayed assistant replies. Components must use these strings instead of their own copies. */
export const RESPONSES = Object.freeze({
  greeting: Object.freeze({
    'en-IN': 'Hello! I am COMRADE. How can I help you?',
    'hi-IN': 'नमस्ते! मैं COMRADE हूँ। मैं आपकी कैसे मदद कर सकता हूँ?',
    'mr-IN': 'नमस्कार! मी COMRADE आहे. मी तुमची कशी मदत करू शकतो?',
  }),
  conversationGreeting: Object.freeze({
    'en-IN': 'Hello! How can I help you?',
    'hi-IN': 'नमस्ते! मैं आपकी कैसे मदद कर सकता हूँ?',
    'mr-IN': 'नमस्कार! मी तुमची कशी मदत करू शकतो?',
  }),
  goodbye: Object.freeze({
    'en-IN': 'Goodbye. Say Hey Comrade when you want to talk again.',
    'hi-IN': 'अलविदा। फिर बात करने के लिए Hey Comrade कहिए।',
    'mr-IN': 'निरोप. पुन्हा बोलण्यासाठी Hey Comrade म्हणा.',
  }),
  inactivityReminder: Object.freeze({
    'en-IN': "I'm still here. What would you like me to do?",
    'hi-IN': 'मैं यहीं हूँ। आप क्या करना चाहते हैं?',
    'mr-IN': 'मी इथे आहे. तुम्हाला काय करायचे आहे?',
  }),
  help: Object.freeze({
    'en-IN':
      'Say Hey Comrade, then a command such as help me, start camera, stop camera, describe my surroundings, find my bottle, read this, read this label, or read this document. After that, keep talking without saying Hey Comrade again. You can also say read again, read slowly, continue reading, stop speaking, go to sleep, stop searching, goodbye, or stop listening. While Comrade is reading aloud, the microphone is paused, so press Stop reading. Describing and finding use the camera and local object detection. Finding reports left, center, or right in the image, not a distance. Printed English is read on this device. It is not navigation, and it does not give medical advice.',
    'hi-IN':
      'Hey Comrade कहकर आदेश दें, जैसे मेरी मदद करो, कैमरा चालू करो, कैमरा बंद करो, मेरे आसपास क्या है, मेरी बोतल ढूंढो, इसे पढ़ो, यह लेबल पढ़ो, या यह दस्तावेज़ पढ़ो। उसके बाद Hey Comrade दोबारा कहे बिना बात करें। आप फिर से पढ़ो, धीरे पढ़ो, पढ़ना जारी रखो, बोलना बंद करो, सो जाओ, खोज बंद करो, अलविदा, या सुनना बंद करो भी कह सकते हैं। जब Comrade पढ़ रहा हो, माइक्रोफ़ोन रुका रहता है, इसलिए पढ़ना रोकें दबाएँ। वर्णन और खोजना कैमरे और इस डिवाइस की वस्तु पहचान का उपयोग करते हैं। खोज चित्र में बाईं ओर, बीच या दाईं ओर बताती है, दूरी नहीं। छपा अंग्रेज़ी पाठ इस डिवाइस पर पढ़ा जाता है। यह रास्ता नहीं बताता और दवा की सलाह नहीं देता।',
    'mr-IN':
      'Hey Comrade म्हणून आदेश द्या, जसे मला मदत करा, कॅमेरा सुरू करा, कॅमेरा बंद करा, माझ्या आजूबाजूला काय आहे, किंवा माझी बाटली शोधा. त्यानंतर Hey Comrade पुन्हा न म्हणता बोला. तुम्ही पुन्हा सांगा, बोलणे बंद करा, झोप जा, शोध बंद करा, निरोप, किंवा ऐकणे बंद करा असेही म्हणू शकता. Comrade मोठ्याने वाचत असताना मायक्रोफोन थांबलेला असतो, त्यामुळे वाचन थांबवा दाबा. वर्णन आणि शोध कॅमेरा आणि या डिव्हाइसवरील वस्तू ओळख वापरतात. शोध चित्रात डावीकडे, मध्य किंवा उजवीकडे सांगतो, अंतर नाही. छापलेला इंग्रजी मजकूर या डिव्हाइसवर वाचला जातो. तो मार्गदर्शन नाही आणि औषध सल्ला देत नाही. बोललेली मराठी ओळखली जात नाही.',
  }),
  visionUnavailable: Object.freeze({
    'en-IN': 'This feature is not available yet.',
    'hi-IN': 'यह सुविधा अभी उपलब्ध नहीं है।',
    'mr-IN': 'हे वैशिष्ट्य अद्याप उपलब्ध नाही.',
  }),
  readingNoText: Object.freeze({
    'en-IN': 'I cannot read any text in the camera view. I will not guess the words.',
    'hi-IN': 'कैमरे के दृश्य में कोई पाठ नहीं पढ़ सका। मैं शब्द अनुमान नहीं लगाऊँगा।',
    'mr-IN': 'कॅमेऱ्याच्या दृश्यात कोणताही मजकूर वाचता आला नाही. मी शब्द अंदाज करणार नाही.',
  }),
  readingLabelNoText: Object.freeze({
    'en-IN': 'I cannot read any text on this label. Hold it steady and ask me to read the label again. I will not guess the words.',
    'hi-IN': 'इस लेबल पर कोई पाठ नहीं पढ़ सका। इसे स्थिर रखकर फिर से लेबल पढ़ने को कहिए। मैं शब्द अनुमान नहीं लगाऊँगा।',
    'mr-IN': 'या लेबलवर कोणताही मजकूर वाचता आला नाही. ते स्थिर धरून पुन्हा लेबल वाचायला सांगा. मी शब्द अंदाज करणार नाही.',
  }),
  readingLabelUncertain: Object.freeze({
    'en-IN': 'I am not certain I read this label correctly, so I will not read those words aloud. Hold the label steady, with more light, and ask me to read the label again. I do not give dosage or treatment advice.',
    'hi-IN': 'मुझे यकीन नहीं है कि मैंने यह लेबल सही पढ़ा, इसलिए वे शब्द ज़ोर से नहीं पढ़ूँगा। लेबल को स्थिर रखें, रोशनी बढ़ाएँ, और फिर से लेबल पढ़ने को कहिए। मैं खुराक या इलाज की सलाह नहीं देता।',
    'mr-IN': 'हा लेबल बरोबर वाचलो याची मला खात्री नाही, म्हणून ते शब्द मोठ्याने वाचणार नाही. लेबल स्थिर धरा, जास्त प्रकाश द्या, आणि पुन्हा लेबल वाचायला सांगा. मी मात्रा किंवा उपचाराचा सल्ला देत नाही.',
  }),
  readingUncertain: Object.freeze({
    'en-IN': 'I am not certain I read this correctly.',
    'hi-IN': 'मुझे यकीन नहीं है कि मैंने यह सही पढ़ा।',
    'mr-IN': 'हे बरोबर वाचले याची मला खात्री नाही.',
  }),
  readingCaptureUncertain: Object.freeze({
    'en-IN': 'This capture looks blurry or unevenly lit, so I will not read the words aloud. Hold it steady, reduce glare, and ask me to read it again.',
    'hi-IN': 'यह चित्र धुंधला या असमान रोशनी वाला है, इसलिए मैं शब्द ज़ोर से नहीं पढ़ूँगा। इसे स्थिर रखें, चमक कम करें, और फिर से पढ़ने को कहिए।',
    'mr-IN': 'हे चित्र धूसर किंवा असमान प्रकाशासारखे आहे, म्हणून मी शब्द मोठ्याने वाचणार नाही. ते स्थिर धरा, चमक कमी करा, आणि पुन्हा वाचायला सांगा.',
  }),
  readingIntro: Object.freeze({
    'en-IN': 'Here is the English text I read.',
    'hi-IN': 'यह अंग्रेज़ी पाठ है जो मैंने पढ़ा।',
    'mr-IN': 'हा इंग्रजी मजकूर मी वाचला.',
  }),
  readingLabelIntro: Object.freeze({
    'en-IN': 'Here is the English text I read on the label. I am only reading the words. I am not giving medical advice.',
    'hi-IN': 'लेबल पर जो अंग्रेज़ी पाठ मैंने पढ़ा, वह यह है। मैं केवल शब्द पढ़ रहा हूँ। मैं दवा की सलाह नहीं दे रहा।',
    'mr-IN': 'लेबलवरील हा इंग्रजी मजकूर मी वाचला. मी फक्त शब्द वाचत आहे. मी वैद्यकीय सल्ला देत नाही.',
  }),
  readingNone: Object.freeze({
    'en-IN': 'There is no reading to continue.',
    'hi-IN': 'जारी रखने के लिए कोई पढ़ना नहीं है।',
    'mr-IN': 'पुढे सुरू करण्यासाठी वाचन नाही.',
  }),
  readingFinished: Object.freeze({
    'en-IN': 'The reading is already finished.',
    'hi-IN': 'पढ़ना पहले ही खत्म हो चुका है।',
    'mr-IN': 'वाचन आधीच संपले आहे.',
  }),
  readingStopped: Object.freeze({
    'en-IN': 'No reading is in progress.',
    'hi-IN': 'अभी कोई पढ़ना जारी नहीं है।',
    'mr-IN': 'सध्या कोणतेही वाचन सुरू नाही.',
  }),
  readingVoiceMissing: Object.freeze({
    'en-IN': 'I found English text, but this device has no English voice to read it aloud. The text is on the screen.',
    'hi-IN': 'अंग्रेज़ी पाठ मिला, पर इस डिवाइस पर उसे ज़ोर से पढ़ने के लिए अंग्रेज़ी आवाज़ नहीं है। पाठ स्क्रीन पर है।',
    'mr-IN': 'इंग्रजी मजकूर सापडला, पण या डिव्हाइसवर तो मोठ्याने वाचण्यासाठी इंग्रजी आवाज नाही. मजकूर स्क्रीनवर आहे.',
  }),
  readingFailed: Object.freeze({
    'en-IN': 'English reading failed before it could read the frame.',
    'hi-IN': 'चित्र पढ़ने से पहले अंग्रेज़ी पढ़ना रुक गया।',
    'mr-IN': 'चित्र वाचण्यापूर्वी इंग्रजी वाचन थांबले.',
  }),
  clarify: Object.freeze({
    'en-IN': 'Sorry, I did not understand. Please repeat.',
    'hi-IN': 'माफ़ कीजिए, मैं समझ नहीं पाया। कृपया दोबारा बोलें।',
    'mr-IN': 'माफ करा, मला समजले नाही. कृपया पुन्हा सांगा.',
  }),
  clarifyObject: Object.freeze({
    'en-IN': 'Please say the name of the object to find.',
    'hi-IN': 'कृपया उस वस्तु का नाम बोलिए जिसे ढूँढना है।',
    'mr-IN': 'कृपया शोधावयाच्या वस्तूचे नाव सांगा.',
  }),
  wentToSleep: Object.freeze({
    'en-IN': 'Going to sleep. Say Wake up to wait for Hey Comrade again, or Stop listening to turn the microphone off.',
    'hi-IN': 'मैं सो रहा हूँ। Hey Comrade का इंतज़ार करने के लिए जागो कहिए, या माइक्रोफ़ोन बंद करने के लिए सुनना बंद करो कहिए।',
    'mr-IN': 'मी झोपत आहे. Hey Comrade ची वाट पाहण्यासाठी उठ म्हणा, किंवा मायक्रोफोन बंद करण्यासाठी ऐकणे बंद करा म्हणा.',
  }),
  wokeUp: Object.freeze({
    'en-IN': 'I am awake. Say Hey Comrade when you want to give a command.',
    'hi-IN': 'मैं जाग गया हूँ। आदेश देने के लिए Hey Comrade कहिए।',
    'mr-IN': 'मी जागा झालो. आदेश देण्यासाठी Hey Comrade म्हणा.',
  }),
  stoppedListening: Object.freeze({
    'en-IN': 'Stopped listening.',
    'hi-IN': 'सुनना बंद किया।',
    'mr-IN': 'ऐकणे बंद केले.',
  }),
  stoppedSpeaking: Object.freeze({
    'en-IN': 'Stopped speaking.',
    'hi-IN': 'बोलना बंद किया।',
    'mr-IN': 'बोलणे बंद केले.',
  }),
  nothingToRepeat: Object.freeze({
    'en-IN': 'There is no earlier response to repeat.',
    'hi-IN': 'दोहराने के लिए कोई पिछला उत्तर नहीं है।',
    'mr-IN': 'पुन्हा सांगण्यासाठी आधीचे उत्तर नाही.',
  }),
  languageChanged: Object.freeze({
    'en-IN': 'I will use English.',
    'hi-IN': 'मैं हिंदी में बात करूँगा।',
    'mr-IN': 'मी मराठीत बोलेन.',
  }),
  languageUnsupported: Object.freeze({
    'en-IN': 'This language is not supported by the offline speech engine. Comrade will not substitute another language.',
    'hi-IN': 'यह भाषा ऑफलाइन वाक् इंजन में समर्थित नहीं है। Comrade दूसरी भाषा का उपयोग नहीं करेगा।',
    'mr-IN': 'ऑफलाइन इंजिनमध्ये मराठी ओळख उपलब्ध नाही. मराठी मॉडेल नाही, आणि त्याऐवजी दुसरी भाषा वापरली जाणार नाही.',
  }),
  permissionDenied: Object.freeze({
    'en-IN': 'Microphone access was blocked. Comrade is not listening.',
    'hi-IN': 'माइक्रोफ़ोन की अनुमति नहीं मिली। Comrade नहीं सुन रहा है।',
    'mr-IN': 'मायक्रोफोनची परवानगी नाकारली. Comrade ऐकत नाही.',
  }),
  unsupportedBrowser: Object.freeze({
    'en-IN': 'This browser cannot run offline speech recognition.',
    'hi-IN': 'यह ब्राउज़र ऑफलाइन वाक् पहचान नहीं चला सकता।',
    'mr-IN': 'हा ब्राउझर ऑफलाइन भाषण ओळख चालवू शकत नाही.',
  }),
  modelMissing: Object.freeze({
    'en-IN': 'The speech model file for this language is missing from the app.',
    'hi-IN': 'इस भाषा की वाक् मॉडल फ़ाइल ऐप में नहीं है।',
    'mr-IN': 'या भाषेची भाषण मॉडेल फाइल अॅपमध्ये नाही.',
  }),
  modelLoadFailed: Object.freeze({
    'en-IN': 'The speech model could not be loaded.',
    'hi-IN': 'वाक् मॉडल लोड नहीं हो सका।',
    'mr-IN': 'भाषण मॉडेल लोड होऊ शकले नाही.',
  }),
  recognizerFailed: Object.freeze({
    'en-IN': 'Speech recognition stopped because of an error.',
    'hi-IN': 'एक त्रुटि के कारण वाक् पहचान रुक गई।',
    'mr-IN': 'त्रुटीमुळे भाषण ओळख थांबली.',
  }),
  microphoneUnavailable: Object.freeze({
    'en-IN': 'The microphone could not be opened.',
    'hi-IN': 'माइक्रोफ़ोन नहीं खोला जा सका।',
    'mr-IN': 'मायक्रोफोन उघडता आला नाही.',
  }),
  cameraStarting: Object.freeze({
    'en-IN': 'Starting camera.',
    'hi-IN': 'कैमरा चालू हो रहा है।',
    'mr-IN': 'कॅमेरा सुरू होत आहे.',
  }),
  cameraStarted: Object.freeze({
    'en-IN': 'Camera is on.',
    'hi-IN': 'कैमरा चालू है।',
    'mr-IN': 'कॅमेरा सुरू आहे.',
  }),
  cameraStopped: Object.freeze({
    'en-IN': 'Camera is off.',
    'hi-IN': 'कैमरा बंद है।',
    'mr-IN': 'कॅमेरा बंद आहे.',
  }),
  cameraNeedsButton: Object.freeze({
    'en-IN': 'Camera permission is needed. Press Start camera and allow the camera.',
    'hi-IN': 'कैमरे की अनुमति चाहिए। कैमरा चालू करें दबाकर कैमरे की अनुमति दें।',
    'mr-IN': 'कॅमेरा परवानगी हवी आहे. कॅमेरा सुरू करा दाबून कॅमेरा परवानगी द्या.',
  }),
  cameraSwitched: Object.freeze({
    'en-IN': 'Switched camera.',
    'hi-IN': 'कैमरा बदल दिया।',
    'mr-IN': 'कॅमेरा बदलला.',
  }),
  cameraDenied: Object.freeze({
    'en-IN': 'Camera access was blocked. The camera is off.',
    'hi-IN': 'कैमरे की अनुमति नहीं मिली। कैमरा बंद है।',
    'mr-IN': 'कॅमेऱ्याची परवानगी नाकारली. कॅमेरा बंद आहे.',
  }),
  cameraMissing: Object.freeze({
    'en-IN': 'No camera was found on this device.',
    'hi-IN': 'इस डिवाइस पर कोई कैमरा नहीं मिला।',
    'mr-IN': 'या डिव्हाइसवर कॅमेरा सापडला नाही.',
  }),
  cameraUnsupported: Object.freeze({
    'en-IN': 'This browser cannot open the camera.',
    'hi-IN': 'यह ब्राउज़र कैमरा नहीं खोल सकता।',
    'mr-IN': 'हा ब्राउझर कॅमेरा उघडू शकत नाही.',
  }),
  cameraFailed: Object.freeze({
    'en-IN': 'The camera could not be started.',
    'hi-IN': 'कैमरा चालू नहीं हो सका।',
    'mr-IN': 'कॅमेरा सुरू होऊ शकला नाही.',
  }),
  cameraNeedsStart: Object.freeze({
    'en-IN': 'The camera is off. Say Start camera first.',
    'hi-IN': 'कैमरा बंद है। पहले कैमरा चालू करो कहिए।',
    'mr-IN': 'कॅमेरा बंद आहे. आधी कॅमेरा सुरू करा म्हणा.',
  }),
  cameraOnlyOne: Object.freeze({
    'en-IN': 'Only one camera is available.',
    'hi-IN': 'केवल एक कैमरा उपलब्ध है।',
    'mr-IN': 'फक्त एक कॅमेरा उपलब्ध आहे.',
  }),
  cameraUnavailable: Object.freeze({
    'en-IN': 'The camera is not connected to the assistant.',
    'hi-IN': 'कैमरा सहायक से जुड़ा नहीं है।',
    'mr-IN': 'कॅमेरा सहाय्यकाशी जोडलेला नाही.',
  }),
  detectionCameraOff: Object.freeze({
    'en-IN': 'The camera is off. Start the camera before I describe anything.',
    'hi-IN': 'कैमरा बंद है। कुछ बताने से पहले कैमरा चालू करें।',
    'mr-IN': 'कॅमेरा बंद आहे. काही सांगण्यापूर्वी कॅमेरा सुरू करा.',
  }),
  detectionModelLoading: Object.freeze({
    'en-IN': 'The object detection model is still loading on this device.',
    'hi-IN': 'वस्तु पहचान मॉडल इस डिवाइस पर अभी लोड हो रहा है।',
    'mr-IN': 'वस्तू ओळख मॉडेल या डिव्हाइसवर अजून लोड होत आहे.',
  }),
  detectionModelFailed: Object.freeze({
    'en-IN': 'The object detection model could not be loaded. I will not guess what is in view.',
    'hi-IN': 'वस्तु पहचान मॉडल लोड नहीं हो सका। मैं दृश्य का अनुमान नहीं लगाऊँगा।',
    'mr-IN': 'वस्तू ओळख मॉडेल लोड होऊ शकले नाही. मी दृश्याचा अंदाज लावणार नाही.',
  }),
  detectionUnsupported: Object.freeze({
    'en-IN': 'This browser cannot run local object detection.',
    'hi-IN': 'यह ब्राउज़र स्थानीय वस्तु पहचान नहीं चला सकता।',
    'mr-IN': 'हा ब्राउझर स्थानिक वस्तू ओळख चालवू शकत नाही.',
  }),
  detectionFailed: Object.freeze({
    'en-IN': 'Object detection failed. I will not guess what is in view.',
    'hi-IN': 'वस्तु पहचान असफल रही। मैं दृश्य का अनुमान नहीं लगाऊँगा।',
    'mr-IN': 'वस्तू ओळख अयशस्वी झाली. मी दृश्याचा अंदाज लावणार नाही.',
  }),
  nothingDetected: Object.freeze({
    'en-IN': 'No recognizable objects were detected.',
    'hi-IN': 'कोई पहचानने योग्य वस्तु नहीं मिली।',
    'mr-IN': 'ओळखता येण्याजोगी कोणतीही वस्तू आढळली नाही.',
  }),
  seeOne: Object.freeze({
    'en-IN': 'I see a {label} {position}.',
    'hi-IN': 'मैं {position} {label} देख रहा हूँ।',
    'mr-IN': 'मला {position} {label} दिसत आहे.',
  }),
  seeMany: Object.freeze({
    'en-IN': 'I see {list}.',
    'hi-IN': 'मैं {list} देख रहा हूँ।',
    'mr-IN': 'मला {list} दिसत आहे.',
  }),
  objectPhrase: Object.freeze({
    'en-IN': 'a {label} {position}',
    'hi-IN': '{label} है {position}',
    'mr-IN': '{label} आहे {position}',
  }),
  positionLeft: Object.freeze({
    'en-IN': 'on the left',
    'hi-IN': 'बाईं ओर',
    'mr-IN': 'डाव्या बाजूला',
  }),
  positionCenter: Object.freeze({
    'en-IN': 'in the center',
    'hi-IN': 'बीच में',
    'mr-IN': 'मध्यभागी',
  }),
  positionRight: Object.freeze({
    'en-IN': 'on the right',
    'hi-IN': 'दाईं ओर',
    'mr-IN': 'उजव्या बाजूला',
  }),
  moreObjects: Object.freeze({
    'en-IN': '{count} more detected objects.',
    'hi-IN': 'और {count} पहचानी गई वस्तुएँ।',
    'mr-IN': 'आणखी {count} ओळखलेल्या वस्तू.',
  }),
  searchFound: Object.freeze({
    'en-IN': 'I can see a {label} {position}.',
    'hi-IN': 'मैं {position} एक {label} देख रहा हूँ।',
    'mr-IN': 'मला {position} एक {label} दिसत आहे.',
  }),
  searchMissing: Object.freeze({
    'en-IN': 'I cannot find a {label} in the current camera view.',
    'hi-IN': 'मुझे मौजूदा कैमरा दृश्य में {label} नहीं दिख रहा।',
    'mr-IN': 'सध्याच्या कॅमेरा दृश्यात मला {label} दिसत नाही.',
  }),
  searchUnsupported: Object.freeze({
    'en-IN': 'I cannot currently identify that object.',
    'hi-IN': 'मैं अभी उस वस्तु को पहचान नहीं सकता।',
    'mr-IN': 'मी सध्या ती वस्तू ओळखू शकत नाही.',
  }),
  searchDisappeared: Object.freeze({
    'en-IN': 'The {label} is no longer in the camera view.',
    'hi-IN': '{label} अब कैमरा दृश्य में नहीं है।',
    'mr-IN': '{label} आता कॅमेरा दृश्यात नाही.',
  }),
  searchCancelled: Object.freeze({
    'en-IN': 'I stopped searching.',
    'hi-IN': 'मैंने खोजना बंद कर दिया।',
    'mr-IN': 'मी शोध बंद केला.',
  }),
  searchNotActive: Object.freeze({
    'en-IN': 'I am not searching for an object.',
    'hi-IN': 'मैं किसी वस्तु को नहीं खोज रहा।',
    'mr-IN': 'मी कोणतीही वस्तू शोधत नाही.',
  }),
  searchCameraOff: Object.freeze({
    'en-IN': 'The camera is off. Say Start camera before I look for an object.',
    'hi-IN': 'कैमरा बंद है। वस्तु खोजने से पहले कैमरा चालू करो कहिए।',
    'mr-IN': 'कॅमेरा बंद आहे. वस्तू शोधण्यापूर्वी कॅमेरा सुरू करा म्हणा.',
  }),
  searchCameraStopped: Object.freeze({
    'en-IN': 'The camera stopped, so I stopped searching.',
    'hi-IN': 'कैमरा बंद हो गया, इसलिए मैंने खोजना बंद कर दिया।',
    'mr-IN': 'कॅमेरा बंद झाला, म्हणून मी शोध बंद केला.',
  }),
  searchSuggestion: Object.freeze({
    'en-IN': 'I cannot identify {requested}. I can look for a {label} instead. Say yes to accept that.',
    'hi-IN': 'मैं {requested} को नहीं पहचानता। मैं इसकी जगह {label} खोज सकता हूँ। स्वीकार करने के लिए हाँ कहिए।',
    'mr-IN': 'मी {requested} ओळखत नाही. मी त्याऐवजी {label} शोधू शकतो. स्वीकारण्यासाठी हो म्हणा.',
  }),
  searchSuggestionDeclined: Object.freeze({
    'en-IN': 'Okay. I will not look for a {label}.',
    'hi-IN': 'ठीक है। मैं {label} नहीं खोजूँगा।',
    'mr-IN': 'ठीक आहे. मी {label} शोधणार नाही.',
  }),
  searchConfirmAgain: Object.freeze({
    'en-IN': 'Say yes to look for a {label}, or no to cancel.',
    'hi-IN': '{label} खोजने के लिए हाँ कहिए, या रद्द करने के लिए नहीं कहिए।',
    'mr-IN': '{label} शोधण्यासाठी हो म्हणा, किंवा रद्द करण्यासाठी नाही म्हणा.',
  }),
  searchModelLoading: Object.freeze({
    'en-IN': 'The object detection model is still loading. I will keep looking for a {label}.',
    'hi-IN': 'वस्तु पहचान मॉडल अभी लोड हो रहा है। मैं {label} खोजता रहूँगा।',
    'mr-IN': 'वस्तू ओळख मॉडेल अजून लोड होत आहे. मी {label} शोधत राहीन.',
  }),
  searchModelFailed: Object.freeze({
    'en-IN': 'The object detection model could not be loaded. I stopped searching and I will not guess.',
    'hi-IN': 'वस्तु पहचान मॉडल लोड नहीं हो सका। मैंने खोजना बंद किया और अनुमान नहीं लगाऊँगा।',
    'mr-IN': 'वस्तू ओळख मॉडेल लोड होऊ शकले नाही. मी शोध थांबवला आणि अंदाज लावणार नाही.',
  }),
  searchDetectionFailed: Object.freeze({
    'en-IN': 'Object detection failed. I stopped searching and I will not guess.',
    'hi-IN': 'वस्तु पहचान असफल रही। मैंने खोजना बंद किया और अनुमान नहीं लगाऊँगा।',
    'mr-IN': 'वस्तू ओळख अयशस्वी झाली. मी शोध थांबवला आणि अंदाज लावणार नाही.',
  }),
  searchDetectorUnsupported: Object.freeze({
    'en-IN': 'This browser cannot run local object detection, so I cannot search.',
    'hi-IN': 'यह ब्राउज़र स्थानीय वस्तु पहचान नहीं चला सकता, इसलिए मैं खोज नहीं कर सकता।',
    'mr-IN': 'हा ब्राउझर स्थानिक वस्तू ओळख चालवू शकत नाही, म्हणून मी शोध करू शकत नाही.',
  }),
  searchPositionLeft: Object.freeze({
    'en-IN': 'on your left',
    'hi-IN': 'बाईं ओर',
    'mr-IN': 'डाव्या बाजूला',
  }),
  searchPositionCenter: Object.freeze({
    'en-IN': 'in the center',
    'hi-IN': 'बीच में',
    'mr-IN': 'मध्यभागी',
  }),
  searchPositionRight: Object.freeze({
    'en-IN': 'on your right',
    'hi-IN': 'दाईं ओर',
    'mr-IN': 'उजव्या बाजूला',
  }),
});

const ERROR_KEYS = Object.freeze({
  permission_denied: 'permissionDenied',
  unsupported_browser: 'unsupportedBrowser',
  language_unsupported: 'languageUnsupported',
  model_missing: 'modelMissing',
  model_load_failed: 'modelLoadFailed',
  recognizer_failed: 'recognizerFailed',
  microphone_unavailable: 'microphoneUnavailable',
  stopped: 'recognizerFailed',
});

export function assistantResponse(language, key) {
  const text = RESPONSES[key]?.[language];
  if (!text) {
    throw new Error(`Missing assistant response ${key} for ${language}.`);
  }
  return text;
}

const CAMERA_ERROR_KEYS = Object.freeze({
  permission_denied: 'cameraDenied',
  camera_missing: 'cameraMissing',
  unsupported_browser: 'cameraUnsupported',
  camera_unavailable: 'cameraFailed',
  camera_off: 'cameraNeedsStart',
  single_camera: 'cameraOnlyOne',
  frame_not_ready: 'cameraFailed',
  frame_capture_failed: 'cameraFailed',
});

export function voiceError(language, code) {
  return assistantResponse(language, ERROR_KEYS[code] ?? 'recognizerFailed');
}

export function cameraMessage(language, code) {
  return assistantResponse(language, CAMERA_ERROR_KEYS[code] ?? 'cameraFailed');
}

export function responseFor(result, language) {
  switch (result.intent) {
    case 'GREETING':
      return assistantResponse(language, 'greeting');
    case 'HELP':
      return assistantResponse(language, 'help');
    case 'DESCRIBE_SURROUNDINGS':
      return assistantResponse(language, 'visionUnavailable');
    case 'READ_TEXT':
    case 'READ_LABEL':
    case 'READ_DOCUMENT':
    case 'READ_AGAIN':
    case 'READ_SLOWLY':
    case 'STOP_READING':
    case 'CONTINUE_READING':
      return null;
    case 'FIND_OBJECT':
      return null;
    case 'STOP_SPEAKING':
      return assistantResponse(language, 'stoppedSpeaking');
    case 'STOP_LISTENING':
      return assistantResponse(language, 'stoppedListening');
    case 'GO_TO_SLEEP':
      return assistantResponse(language, 'wentToSleep');
    case 'WAKE_UP':
      return assistantResponse(language, 'wokeUp');
    case 'GOODBYE':
      return assistantResponse(language, 'goodbye');
    case 'CHANGE_LANGUAGE':
      return assistantResponse(result.targetLanguage, 'languageChanged');
    case 'START_CAMERA':
    case 'STOP_CAMERA':
    case 'SWITCH_CAMERA':
    case 'CANCEL_SEARCH':
    case 'REPEAT_RESPONSE':
      return null;
    case 'UNKNOWN':
    case 'AMBIGUOUS':
    default:
      return assistantResponse(language, 'clarify');
  }
}
