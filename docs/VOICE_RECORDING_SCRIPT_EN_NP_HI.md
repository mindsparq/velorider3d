# VeloRider 3D — Conversational Rider Voice Script (EN / NE / HI)

Drop your own studio-recorded MP3 files directly into `public/audio/voice/<lang>/` using the exact filenames below to replace the bundled neural placeholder clips automatically.

- **Format:** Mono MP3 (`48–96 kbps`, normalized `-14 LUFS`, tight silence)
- **Male Rider:** `<lang>/<id>_m.mp3` · **Female Rider:** `<lang>/<id>_f.mp3`
- **Crew Spotter / Enemy:** `en/<id>.mp3`

| Clip ID | Speaker | Events | Mood | English (`en`) | Nepali (`ne`) | Hindi (`hi`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `r_start_1` | `rider` | `start` | normal | Alright, engine sounds clean... let's roll out. | ल है, बाइक रेडी छ... अब हिँडौँ। | चलो, बाइक बढ़िया लग रही है... निकलते हैं। |
| `r_start_2` | `rider` | `start` | excited | Copy that, rolling out now. Open road ahead! | बुझें, अब निस्किएँ। बाटो खुल्ला छ! | समझ गया, निकल रहा हूँ। आगे खुला रास्ता है! |
| `r_start_3` | `rider` | `start` | normal | Deep breath... let's make this a clean run. | सास फेर... आज राम्रो राइड गरौँ। | गहरी साँस... चलो आज बढ़िया राइड करते हैं। |
| `r_start_4` | `rider` | `start` | happy | Helmet locked, throttle ready. See you at the checkpoint. | हेल्मेट लाग्यो, तयार छु। चेकप्वाइन्टमा भेटौँला। | हेलमेट सेट, रेडी हूँ। चेकपॉइंट पर मिलते हैं। |
| `c_start_1` | `crew` | `start` | normal | Radio check — you're loud and clear. Watch the traffic flow and have fun out there. | — | — |
| `c_start_2` | `crew` | `start` | normal | Telemetry is green. First checkpoint's at one point five K — bring it in hot. | — | — |
| `r_warn_1` | `rider` | `collision_warn` | urgent | Whoa, hey! Watch out! | ओहो, ए! होसियार! | अरे, अरे! बचके! |
| `r_warn_2` | `rider` | `collision_warn` | urgent | Hey! Right in front of me! | ए! ठ्याक्कै अगाडि आयो! | अरे! बिल्कुल सामने आ गया! |
| `r_warn_3` | `rider` | `collision_warn` | urgent | Careful, careful — hard left! | बच है, बच — साइड काट! | संभल के, संभल के — साइड में! |
| `r_warn_4` | `rider` | `collision_warn` | urgent | Whoa! Did not see him brake! | बाफ रे! एक्कासी ब्रेक हान्यो! | अरे बाप रे! अचानक ब्रेक मार दिया! |
| `r_rel_1` | `rider` | `dodge_relief` | happy | Phew... barely cleared that. | उफ्... झन्डै जोगियो यार। | उफ़... बाल-बाल निकल गए। |
| `r_rel_2` | `rider` | `dodge_relief` | happy | Okay, okay — still on two wheels. Heart's racing. | ठिक छ, ठिक छ — मुटु ढुकढुक भयो! | ठीक है, ठीक है — दिल की धड़कन बढ़ गई! |
| `r_rel_3` | `rider` | `dodge_relief` | normal | That was way too tight. Back in rhythm. | धेरै नजिक पुग्यो। ल अब सम्हालियो। | बहुत क़रीब से निकला। चलो वापस लय में। |
| `r_rel_4` | `rider` | `dodge_relief` | happy | Not today! Still rolling clean. | आज छोडिन्न! अझै ठिक छ। | आज नहीं! अभी भी स्मूद चल रहा हूँ। |
| `r_hit_1` | `rider` | `hit` | pain | Ugh! Clipped that pretty hard. | ऐया! मज्जाले लाग्यो नि! | आह! ज़ोर से लग गया! |
| `r_hit_2` | `rider` | `hit` | pain | Ow! My mirror nearly came off! | उफ्! ऐना झन्डै उड्यो! | अरे! शीशा उड़ते-उड़ते बचा! |
| `r_hit_3` | `rider` | `hit` | pain | Damn, that rattled the handlebars. | ओहो, ह्यान्डल मज्जाले हल्लियो! | ओह, पूरा हैंडल हिल गया! |
| `r_hit_4` | `rider` | `hit` | pain | Okay, shake it off — keep your eyes up. | ल सम्हाल... अगाडि ध्यान दे। | चलो संभालो... नज़र आगे रखो। |
| `r_rec_1` | `rider` | `recovery` | normal | Yeah, bike feels fine. Back on pace. | बाइक ठिक छ। फेरि स्पिडमा आएँ। | बाइक ठीक है। वापस रफ़्तार में। |
| `r_rec_2` | `rider` | `recovery` | happy | Alright, recovered nicely. Focus up. | ल राम्रोसँग सम्हालियो। ध्यान दिउँ। | बढ़िया संभल गया। अब फोकस। |
| `r_rec_3` | `rider` | `recovery` | normal | That woke me up. No more mistakes. | अब त ब्युँझियो यार। गल्ती नगरौँ। | अब नींद खुल गई! अब कोई ग़लती नहीं। |
| `r_crash_1` | `rider` | `crash` | pain | Oh no, no, no! Watch out! | अरे होइन, होइन! लडियो! | अरे नहीं, नहीं! गया! |
| `r_crash_2` | `rider` | `crash` | pain | Argh! I couldn't clear it in time! | ऐया! टाइममै काट्न सकिएन! | आह! टाइम पर नहीं मोड़ पाया! |
| `r_crash_3` | `rider` | `crash` | pain | Ugh... that hurt. Bike is down. | उफ्... साह्रै दुख्यो। बाइक लड्यो। | उफ़... बहुत लगा। बाइक गिर गई। |
| `r_zap_1` | `rider` | `zap` | urgent | Ah! Drone got a lock on me! | ऐया! ड्रोनले ठ्याक्कै हान्यो! | आह! ड्रोन ने निशाना लगा लिया! |
| `r_zap_2` | `rider` | `zap` | urgent | Whoa, felt that shock! Taking evasive line. | ओहो, झट्का लाग्यो! लेन बदलौँ। | ओह, झटका लगा! लेन बदलनी होगी। |
| `r_zap_3` | `rider` | `zap` | urgent | Stop shooting at my bike, seriously! | मेरो बाइकमा नहान् न यार! | मेरी बाइक पर मारना बंद करो! |
| `r_jump_1` | `rider` | `jump` | excited | Here we go — lift off! | ल है — हावामा उडियो! | ये लो — उड़ गए ऊपर! |
| `r_jump_2` | `rider` | `jump` | excited | Whoa, nice air off that ramp! | वाह, क्या मज्जाले उफ्रियो! | वाह, क्या शानदार जंप था! |
| `r_jump_3` | `rider` | `jump` | happy | Up we go — keep it straight. | माथि गयो — सिधा राख है। | ऊपर गए — बस सीधा रखना। |
| `r_jump_4` | `rider` | `jump` | excited | Oh yeah! Getting some height! | आहा! मज्जाले माथि पुग्यो! | वाह! काफ़ी ऊपर गए! |
| `r_air_1` | `rider` | `airborne` | happy | Man, that hangtime feels awesome. | हावामा तैरिँदा क्या मज्जा आउने! | हवा में तैरने का मज़ा ही अलग है! |
| `r_air_2` | `rider` | `airborne` | normal | Line up the tires... easy does it. | चक्का सिधा राखौँ... आरामले। | टायर सीधे रखो... आराम से। |
| `r_air_3` | `rider` | `airborne` | happy | Everything looks so quiet from up here. | माथिबाट त पूरै शान्त देखिन्छ नि। | ऊपर से तो सब शांत लगता है। |
| `r_land_1` | `rider` | `landing` | happy | Smooth touchdown. Suspension held up. | एकदम स्मूथ ल्यान्ड भयो। | एकदम स्मूद लैंडिंग हुई। |
| `r_land_2` | `rider` | `landing` | happy | Nailed it! Straight back on the throttle. | सही ल्यान्डिङ! फेरि ग्यास दिउँ। | बढ़िया लैंड किया! वापस रेस दो। |
| `r_land_3` | `rider` | `landing` | normal | Touchdown — good, both tires planted. | ल जमिनमा आइपुगियो, ठिक छ। | जमीन पर आ गए, सब ठीक है। |
| `r_stunt_1` | `rider` | `stunt` | excited | Holding that front wheel up nicely! | वाह, अगाडिको चक्का क्या उठ्यो! | वाह, क्या बढ़िया व्हीली लगी है! |
| `r_stunt_2` | `rider` | `stunt` | happy | Balance feels dialed in right now. | आज त ब्यालेन्स गजब छ। | आज तो बैलेंस कमाल का है। |
| `r_stunt_3` | `rider` | `stunt` | excited | Look at that wheelie — pure control. | हेर् न यो ह्विली — पूरा कन्ट्रोल! | देखो ये व्हीली — पूरा कंट्रोल! |
| `r_near_1` | `rider` | `near_miss` | normal | That was close — real close. | झन्डै छोयो यार, साह्रै नजिक। | बहुत क़रीब था यार, बाल-बाल बचे। |
| `r_near_2` | `rider` | `near_miss` | happy | Threaded right through the gap! | ठ्याक्कै ग्यापबाट सट्ट छिर्यो! | बिल्कुल गैप से मक्खन निकला! |
| `r_near_3` | `rider` | `near_miss` | urgent | Whoa, inches to spare there! | ओहो, एक इन्च मात्रै बाँकी थियो! | अरे, बस इंच भर से बचा! |
| `r_near_4` | `rider` | `near_miss` | happy | Clean squeeze, didn't even touch paint. | कस्तो सफा निस्कियो! | कितना साफ़ निकल गया! |
| `r_pow_1` | `rider` | `powerup` | happy | Grabbed a cell — feeling good. | सेल मिल्यो — दामी छ। | सेल मिल गया — बढ़िया है। |
| `r_pow_2` | `rider` | `powerup` | normal | Shield topped up. That helps. | ढाल फुल हुँदैछ, काम लाग्छ। | शील्ड बढ़ गई, काम आएगी। |
| `r_pow_3` | `rider` | `powerup` | happy | Extra juice in the tank, let's use it. | नाइट्रो आयो, अब रफ्तार बढाउँ। | नाइट्रो मिल गया, अब खींचते हैं। |
| `r_mega_1` | `rider` | `mega_powerup` | excited | Oh yeah! Full power surge — let's fly! | आहा! फुल पावर आयो — अब उडौँ! | वाह! फुल पावर आ गई — चलो उड़ते हैं! |
| `r_mega_2` | `rider` | `mega_powerup` | excited | Everything's lit up — maximum boost! | सबै चार्ज फुल भयो — क्या मज्जा! | सब फुल चार्ज — ज़बरदस्त बूस्ट! |
| `r_mega_3` | `rider` | `mega_powerup` | happy | That hit the spot — unstoppable right now. | यही चाहिएको थियो — अब कसले रोक्छ! | यही चाहिए था — अब कौन रोकेगा! |
| `r_dance_1` | `rider` | `checkpoint_dance` | happy | Checkpoint cleared! Mega power secured — time to celebrate! | चेकप्वाइन्ट पार! मेगा पावर मिल्यो — एकछिन नाचौँ! | चेकपॉइंट पार! मेगा पावर मिल गया — थोड़ा जश्न तो बनता है! |
| `r_dance_2` | `rider` | `checkpoint_dance` | excited | Yeah! Full shield, fresh nitro — best pit stop ever! | वाह! फुल ढाल, फुल नाइट्रो — दामी पिट स्टप! | वाह! फुल शील्ड, नया नाइट्रो — क्या पिट स्टॉप है! |
| `r_dance_3` | `rider` | `checkpoint_dance` | happy | Got it! Feeling awesome — alright, back on the bike! | पाइयो! मज्जा आयो — ल अब फेरि दौडौँ! | मिल गया! मज़ा आ गया — चलो अब फिर से निकलते हैं! |
| `r_lvl_1` | `rider` | `level_up` | excited | Yes! Level up! All that riding paid off! | येस! लेभल अप! मिहिनेत रंग ल्यायो! | येस! लेवल अप! मेहनत रंग लाई! |
| `r_lvl_2` | `rider` | `level_up` | happy | New level unlocked — feeling faster already. | नयाँ लेभल खुल्यो — झन् तेज लाग्दैछ! | नया लेवल अनलॉक — और तेज़ लग रहा है! |
| `r_lvl_3` | `rider` | `level_up` | excited | Boom! Moving up the ranks! | दामी! र्याङ्क माथि गयो! | धमाका! रैंक ऊपर गई! |
| `r_over_1` | `rider` | `overtake` | happy | Clean pass. | सफा ओभरटेक। | साफ़ पास। |
| `r_over_2` | `rider` | `overtake` | normal | On your left — thanks. | साइडबाट गएँ है। | साइड से निकल रहा हूँ। |
| `r_over_3` | `rider` | `overtake` | happy | Nice and smooth past that one. | मज्जाले पार भयो। | बढ़िया स्मूद निकल गए। |
| `r_combo_1` | `rider` | `combo_streak` | excited | Four in a row! We're locked in! | लगातार ओभरटेक! रिदम दामी छ! | लगातार पास! ग़ज़ब रिदम है! |
| `r_combo_2` | `rider` | `combo_streak` | excited | I'm in the zone right now — nobody's touching this pace. | अहिले त पूरै फ्लोमा छु — क्या रफ्तार! | अभी तो पूरे ज़ोन में हूँ — कोई टक्कर नहीं! |
| `r_combo_3` | `rider` | `combo_streak` | happy | Combo's climbing fast! Keep threading the needle. | कम्बो बढ्दैछ! यस्तै चलाइरहौँ। | कॉम्बो बढ़ रहा है! ऐसे ही निकालते रहो। |
| `r_veh_1` | `rider` | `vehicle_down` | excited | Lane cleared! Keep moving. | बाटो खुल्यो! अघि बढ। | लेन साफ़! आगे बढ़ते रहो। |
| `r_veh_2` | `rider` | `vehicle_down` | normal | Direct hit — straight through. | ठ्याक्कै लाग्यो — सिधा जाऊ। | सीधा लगा — निकल चलो। |
| `r_drone_1` | `rider` | `drone_down` | excited | Got him! One less drone on our tail. | खस्यो! एउटा ड्रोन घट्यो। | गया! एक ड्रोन कम हुआ। |
| `r_drone_2` | `rider` | `drone_down` | happy | Scratch one hostile. Sky's looking clearer. | ड्रोन समाप्त। माथि खाली भयो। | एक दुश्मन साफ़। आसमान खुला। |
| `r_drone_3` | `rider` | `drone_down` | excited | Clean shot — knocked right out of the air! | क्या सट! हावामै खसाइदिएँ! | क्या शॉट! हवा में ही गिरा दिया! |
| `r_low_1` | `rider` | `low_health` | urgent | Hull's taking a beating — gotta play this smart. | बाइक कमजोर भयो — अलि सम्हालेर चलाऊँ। | बाइक कमज़ोर है — थोड़ा संभलकर। |
| `r_low_2` | `rider` | `low_health` | urgent | One more hard hit and I'm done. Watch for a repair kit. | अब अर्को चोट थेग्दैन। रिपेयर किट हेरौँ। | एक और झटका नहीं सह पाऊँगा। रिपेयर किट ढूँढो। |
| `r_spd150_1` | `rider` | `speed_150` | excited | Passing one fifty — wind's really picking up now. | डेढ सय कट्यो — हावा मज्जाले चल्यो। | डेढ़ सौ पार — हवा तेज़ हो गई। |
| `r_spd150_2` | `rider` | `speed_150` | happy | One fifty km an hour, feels effortless on this bike. | डेढ सयको स्पिड, बाइक त मक्खन छ। | डेढ़ सौ की रफ़्तार, बाइक मक्खन चल रही है। |
| `r_spd200_1` | `rider` | `speed_200` | excited | Two hundred! Tunnel vision kicking in — love this rush! | दुई सय! क्या थ्रिल छ यार! | दो सौ! क्या थ्रिल आ रहा है! |
| `r_spd200_2` | `rider` | `speed_200` | urgent | Over two hundred — gotta stay laser focused. | दुई सय माथि पुग्यो — पूरा फोकस। | दो सौ के ऊपर — पूरा ध्यान आगे। |
| `r_spd250_1` | `rider` | `speed_250` | excited | Two fifty! Everything's just a blur right now! | अढाई सय! सब धमिलो भइसक्यो! | ढाई सौ! सब कुछ धुँधला हो रहा है! |
| `c_rain_1` | `crew` | `ctx_rain` | normal | Heads up, asphalt's slick out there — brake a little earlier than usual. | — | — |
| `r_rain_1` | `rider` | `ctx_rain` | normal | Copy that, rain's hitting the visor hard. Going easy on the brakes. | बुझें, पानी भाइजरमा पर्यो। ब्रेक अलि चाँडै लाउँछु। | समझ गया, वाइज़र पर बारिश पड़ रही है। ब्रेक पहले लूँगा। |
| `r_rain_2` | `rider` | `ctx_rain` | normal | Wet road makes this way trickier... tires are gripping okay though. | भिजेको बाटो अलि गाह्रो छ... तर टायर ठिक छ। | गीली सड़क मुश्किल है... पर टायर पकड़ रहे हैं। |
| `c_snow_1` | `crew` | `ctx_snow` | normal | Visibility's dropping in the snow fog. Keep your high beam sharp. | — | — |
| `r_snow_1` | `rider` | `ctx_snow` | normal | Yeah, freezing out here! Holding a smooth line through the fog. | बाफ रे, जाडो छ! कुहिरोमा आरामले चलाउँछु। | अरे बड़ी ठंड है! कोहरे में आराम से निकालूँगा। |
| `c_night_1` | `crew` | `ctx_night` | normal | Night run looks clean on telemetry. Keep an eye on tail lights. | — | — |
| `r_night_1` | `rider` | `ctx_night` | happy | Love riding at night — city lights just streak right past. | रातको राइड त झनै दामी लाग्छ। | रात में राइड करने का मज़ा ही अलग है। |
| `r_ww_1` | `rider` | `ctx_wrong_way` | urgent | Wrong way lane — headlights coming straight at me! | विपरीत लेनमा छु — अगाडिबाट गाडी आयो! | रॉन्ग साइड में हूँ — सामने से गाड़ी आ रही है! |
| `c_ww_1` | `crew` | `ctx_wrong_way` | urgent | Double points, sure — just don't get clipped by oncoming traffic! | — | — |
| `c_traf_1` | `crew` | `ctx_heavy_traffic` | normal | Traffic's bunching up ahead — look for the open shoulder lane. | — | — |
| `r_traf_1` | `rider` | `ctx_heavy_traffic` | normal | See it. Weaving through cleanly, hang tight. | देखें। बिस्तारै ग्यापबाट निस्कन्छु। | देख रहा हूँ। आराम से गैप से निकलता हूँ। |
| `r_traf_2` | `rider` | `ctx_heavy_traffic` | urgent | Wall of cars here... gotta time this gap right. | पुरै जाम जस्तो छ... सही मौका हेरौँ। | काफ़ी भीड़ है... सही मौका देखकर निकलता हूँ। |
| `c_calm_1` | `crew` | `ctx_calm` | normal | Smooth pace so far. You're right on schedule for the next checkpoint. | — | — |
| `r_calm_1` | `rider` | `ctx_calm` | happy | Feels effortless today. The bike's humming. | आज त बाइक चलाउन क्या आनन्द छ। | आज तो बाइक चलाने में बड़ा सुकून है। |
| `c_calm_2` | `crew` | `ctx_calm` | normal | Remember to lean into the curves and keep that speed up past a hundred. | — | — |
| `r_calm_2` | `rider` | `ctx_calm` | normal | Got it — staying sharp, keeping the momentum. | ल ठिक छ — ध्यान दिएकै छु। | समझ गया — ध्यान है, स्पीड बनाए रखता हूँ। |
| `r_calm_3` | `rider` | `ctx_calm` | happy | Nothing beats an open highway and a tuned engine. | खुल्ला हाइवे र बाइकको आवाज — गजब! | खुला हाइवे और इंजन की आवाज़ — लाजवाब! |
| `r_dbant_1` | `rider` | `drone_banter` | urgent | Heads up, drone buzzing right above the road! | होसियार, माथि ड्रोन घुम्दैछ! | देखो, ऊपर ड्रोन मंडरा रहा है! |
| `e_bant_1` | `enemy` | `drone_banter` | excited | Found you, biker! Nowhere to hide on this highway. | — | — |
| `e_bant_2` | `enemy` | `drone_banter` | normal | Locking on. Let's see how fast that little bike really is. | — | — |
| `e_drone_1` | `enemy` | `drone_down` | urgent | Hey! You just wrecked my scout unit! | — | — |
| `e_drone_2` | `enemy` | `drone_down` | urgent | Signal lost! Deploying backup. | — | — |
| `e_zap_1` | `enemy` | `zap` | excited | Direct hit! Bet that woke you up. | — | — |
| `e_zap_2` | `enemy` | `zap` | normal | Shield's dropping, rider. Slow down. | — | — |
