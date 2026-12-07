/* Licence Run — game code. Licensed under the Apache License 2.0. */
{
'use strict';
const $=s=>document.querySelector(s);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const rnd=(a,b)=>a+Math.random()*(b-a);
const pick=a=>a[Math.floor(Math.random()*a.length)];
const LW=3.5, SP=100;
const AV=[[1,0],[0,1],[-1,0],[0,-1]]; // arm vectors E,S,W,N (x right, z down)

/* ================= i18n ================= */
const T={
en:{tag:'A night-time driving exam in your browser. Drive a car, motorcycle, truck or bus through town, along country roads and onto the motorway — the examiner marks every move by the real rules of Germany, France or Bulgaria.',country:'Country rules',language:'Language',vehicle:'Vehicle',mode:'Mode',time:'Time',exam:'Exam',practice:'Practice',night:'Night',day:'Day',start:'Start the exam',startP:'Start practising',keys:'W/↑ throttle · S/↓ brake & reverse · A/D steer · Q/E indicators · B seatbelt · C camera · M map · N sound · Esc pause',A:'Motorcycle (A)',B:'Car (B)',C:'Truck (C)',D:'Bus (D)',limits:'Default speed limits for this vehicle',urban:'In town',z30:'Zone 30',rural:'Outside town',motorway:'Motorway',noLimit:'none',scoring:'How the examiner marks you',priority:'Right of way',prioText:'At junctions without signs or lights, give way to traffic coming from your right. Signs and traffic lights override this. When turning left, let oncoming traffic go first.',turnL:'Turn left',turnR:'Turn right',straight:'Go straight on',follow:'Follow the road',dest:'Pull over and stop on the right',inM:'in {d} m',reroute:'Wrong turn — the examiner gives you a new route.',belt:'Fasten your seatbelt (B), then follow the directions.',faults:'Faults',minor:'minor',major:'major',serious:'serious',info:'note',pass:'Passed',fail:'Not passed',stopped:'The examiner stopped the test',complete:'Test complete',retry:'Retry',menu:'Menu',keep:'Keep driving',resume:'Resume',paused:'Paused',deMinor:'Minor fault points',frScore:'Score',bgPts:'Penalty points',bgMajor:'from major errors',noFaults:'No faults recorded. Clean drive.',zTown:'Town',zZ30:'Zone 30',zRural:'Country road',zMotorway:'Motorway',advisory:'advisory 130',simNote:'Training game, not an official exam. Rules are simplified — check your official handbook.',de:'Germany',fr:'France',bg:'Bulgaria',rAccum:'Too many minor faults.',rLow:'Score fell below 20 points.',rSerious:'Serious fault: ',rPts:'Penalty point limit reached.',newRoute:'Route complete — here is a new one.',km:'km/h',skill:'Skill',pts:'Points',when:'Time',fault:'Fault',sev:'Type',probNote:'France: learner and probationary drivers are limited to 110 km/h on motorways (130 for experienced drivers).',deNote:'Germany: no general motorway limit for cars and motorcycles (130 advised). Posted signs always apply.',postNote:'Signs on the map lower these limits in places (70 on one country road, 120 on part of the motorway).',wouldFail:'In a real exam this would fail you.',mute:'Sound off',unmute:'Sound on'},
de:{tag:'Eine nächtliche Fahrprüfung im Browser. Fahre Pkw, Motorrad, Lkw oder Bus durch die Stadt, über Landstraßen und auf die Autobahn — der Prüfer bewertet jeden Handgriff nach den echten Regeln von Deutschland, Frankreich oder Bulgarien.',country:'Länderregeln',language:'Sprache',vehicle:'Fahrzeug',mode:'Modus',time:'Tageszeit',exam:'Prüfung',practice:'Übung',night:'Nacht',day:'Tag',start:'Prüfung starten',startP:'Übung starten',keys:'W/↑ Gas · S/↓ Bremse & rückwärts · A/D lenken · Q/E Blinker · B Gurt · C Kamera · M Karte · N Ton · Esc Pause',A:'Motorrad (A)',B:'Pkw (B)',C:'Lkw (C)',D:'Bus (D)',limits:'Höchstgeschwindigkeit für dieses Fahrzeug',urban:'Innerorts',z30:'Tempo-30-Zone',rural:'Außerorts',motorway:'Autobahn',noLimit:'keine',scoring:'So bewertet der Prüfer',priority:'Vorfahrt',prioText:'An Kreuzungen ohne Schilder oder Ampel gilt rechts vor links. Schilder und Ampeln gehen vor. Beim Linksabbiegen den Gegenverkehr durchlassen.',turnL:'Links abbiegen',turnR:'Rechts abbiegen',straight:'Geradeaus',follow:'Dem Straßenverlauf folgen',dest:'Rechts ranfahren und anhalten',inM:'in {d} m',reroute:'Falsch abgebogen — der Prüfer gibt eine neue Strecke vor.',belt:'Anschnallen (B), dann den Anweisungen folgen.',faults:'Fehler',minor:'leicht',major:'schwer',serious:'erheblich',info:'Hinweis',pass:'Bestanden',fail:'Nicht bestanden',stopped:'Der Prüfer hat die Prüfung abgebrochen',complete:'Prüfung beendet',retry:'Nochmal',menu:'Menü',keep:'Weiterfahren',resume:'Weiter',paused:'Pause',deMinor:'Punkte leichter Fehler',frScore:'Punkte',bgPts:'Strafpunkte',bgMajor:'aus schweren Fehlern',noFaults:'Keine Fehler. Saubere Fahrt.',zTown:'Innerorts',zZ30:'Tempo-30-Zone',zRural:'Landstraße',zMotorway:'Autobahn',advisory:'Richtgeschw. 130',simNote:'Lernspiel, keine amtliche Prüfung. Regeln vereinfacht — maßgeblich sind die offiziellen Unterlagen.',de:'Deutschland',fr:'Frankreich',bg:'Bulgarien',rAccum:'Zu viele leichte Fehler.',rLow:'Punktzahl unter 20 gefallen.',rSerious:'Erheblicher Fehler: ',rPts:'Strafpunktgrenze erreicht.',newRoute:'Strecke geschafft — hier ist eine neue.',km:'km/h',skill:'Kompetenz',pts:'Punkte',when:'Zeit',fault:'Fehler',sev:'Art',probNote:'Frankreich: Fahrschüler und Fahranfänger dürfen auf der Autobahn höchstens 110 km/h fahren (sonst 130).',deNote:'Deutschland: kein allgemeines Tempolimit für Pkw und Motorräder auf der Autobahn (Richtgeschwindigkeit 130). Schilder gelten immer.',postNote:'Schilder auf der Karte senken die Limits stellenweise (70 auf einer Landstraße, 120 auf einem Autobahnabschnitt).',wouldFail:'In einer echten Prüfung wärst du jetzt durchgefallen.',mute:'Ton aus',unmute:'Ton an'},
fr:{tag:'Un examen de conduite de nuit dans votre navigateur. Conduisez une voiture, une moto, un poids lourd ou un autocar en ville, sur route et sur autoroute — l’inspecteur note chaque geste selon les vraies règles de l’Allemagne, de la France ou de la Bulgarie.',country:'Règles du pays',language:'Langue',vehicle:'Véhicule',mode:'Mode',time:'Moment',exam:'Examen',practice:'Entraînement',night:'Nuit',day:'Jour',start:'Commencer l’examen',startP:'Commencer l’entraînement',keys:'W/↑ accélérer · S/↓ freiner & reculer · A/D diriger · Q/E clignotants · B ceinture · C caméra · M carte · N son · Échap pause',A:'Moto (A)',B:'Voiture (B)',C:'Poids lourd (C)',D:'Autocar (D)',limits:'Vitesses maximales pour ce véhicule',urban:'En agglomération',z30:'Zone 30',rural:'Hors agglomération',motorway:'Autoroute',noLimit:'aucune',scoring:'Comment l’inspecteur vous note',priority:'Priorités',prioText:'Aux intersections sans panneau ni feu : priorité à droite. Les panneaux et les feux priment. En tournant à gauche, laissez passer les véhicules venant en face.',turnL:'Tournez à gauche',turnR:'Tournez à droite',straight:'Continuez tout droit',follow:'Suivez la route',dest:'Garez-vous et arrêtez-vous à droite',inM:'dans {d} m',reroute:'Mauvaise direction — l’inspecteur vous donne un nouvel itinéraire.',belt:'Bouclez votre ceinture (B), puis suivez les indications.',faults:'Erreurs',minor:'légère',major:'grave',serious:'éliminatoire',info:'remarque',pass:'Reçu',fail:'Ajourné',stopped:'L’inspecteur a arrêté l’examen',complete:'Examen terminé',retry:'Recommencer',menu:'Menu',keep:'Continuer à rouler',resume:'Reprendre',paused:'Pause',deMinor:'Points de fautes légères',frScore:'Note',bgPts:'Points de pénalité',bgMajor:'issus d’erreurs graves',noFaults:'Aucune erreur. Conduite parfaite.',zTown:'Agglomération',zZ30:'Zone 30',zRural:'Route',zMotorway:'Autoroute',advisory:'130 conseillé',simNote:'Jeu d’entraînement, pas un examen officiel. Règles simplifiées — référez-vous aux sources officielles.',de:'Allemagne',fr:'France',bg:'Bulgarie',rAccum:'Trop de fautes légères.',rLow:'Note inférieure à 20 points.',rSerious:'Faute éliminatoire : ',rPts:'Limite de points atteinte.',newRoute:'Itinéraire terminé — en voici un nouveau.',km:'km/h',skill:'Compétence',pts:'Points',when:'Temps',fault:'Erreur',sev:'Type',probNote:'France : élèves et jeunes conducteurs limités à 110 km/h sur autoroute (130 pour les conducteurs confirmés).',deNote:'Allemagne : pas de limite générale sur autoroute pour voitures et motos (130 conseillé). Les panneaux s’appliquent toujours.',postNote:'Des panneaux abaissent ces limites par endroits (70 sur une route, 120 sur une partie de l’autoroute).',wouldFail:'À l’examen, cette erreur serait éliminatoire.',mute:'Son coupé',unmute:'Son activé'},
bg:{tag:'Нощен шофьорски изпит в браузъра. Карайте кола, мотоциклет, камион или автобус през града, по извънградски пътища и по магистралата — изпитващият оценява всяко действие по реалните правила на Германия, Франция или България.',country:'Правила на държава',language:'Език',vehicle:'Превозно средство',mode:'Режим',time:'Време',exam:'Изпит',practice:'Упражнение',night:'Нощ',day:'Ден',start:'Започни изпита',startP:'Започни упражнение',keys:'W/↑ газ · S/↓ спирачка и назад · A/D волан · Q/E мигачи · B колан · C камера · M карта · N звук · Esc пауза',A:'Мотоциклет (A)',B:'Лек автомобил (B)',C:'Камион (C)',D:'Автобус (D)',limits:'Максимална скорост за това превозно средство',urban:'В населено място',z30:'Зона 30',rural:'Извън населено място',motorway:'Магистрала',noLimit:'няма',scoring:'Как оценява изпитващият',priority:'Предимство',prioText:'На кръстовища без знаци и светофар пропуснете идващите отдясно. Знаците и светофарите имат предимство пред това правило. При ляв завой пропуснете насрещните.',turnL:'Завийте наляво',turnR:'Завийте надясно',straight:'Продължете направо',follow:'Следвайте пътя',dest:'Отбийте и спрете вдясно',inM:'след {d} м',reroute:'Грешен завой — изпитващият дава нов маршрут.',belt:'Поставете колана (B) и следвайте указанията.',faults:'Грешки',minor:'второстепенна',major:'съществена',serious:'опасна',info:'бележка',pass:'Издържан',fail:'Неиздържан',stopped:'Изпитващият прекрати изпита',complete:'Изпитът приключи',retry:'Отначало',menu:'Меню',keep:'Продължи да караш',resume:'Продължи',paused:'Пауза',deMinor:'Точки за леки грешки',frScore:'Точки',bgPts:'Наказателни точки',bgMajor:'от съществени грешки',noFaults:'Няма грешки. Чисто каране.',zTown:'Населено място',zZ30:'Зона 30',zRural:'Извънградски път',zMotorway:'Магистрала',advisory:'препоръчителна 130',simNote:'Учебна игра, не е официален изпит. Правилата са опростени — проверете официалните източници.',de:'Германия',fr:'Франция',bg:'България',rAccum:'Твърде много леки грешки.',rLow:'Резултатът падна под 20 точки.',rSerious:'Опасна грешка: ',rPts:'Достигнат лимит на наказателни точки.',newRoute:'Маршрутът е завършен — ето нов.',km:'км/ч',skill:'Умение',pts:'Точки',when:'Време',fault:'Грешка',sev:'Вид',probNote:'Франция: кандидатите и младите шофьори са ограничени до 110 км/ч на магистрала (130 за опитните).',deNote:'Германия: няма общо ограничение по магистралите за коли и мотоциклети (препоръчва се 130). Знаците важат винаги.',postNote:'Знаци по картата намаляват тези ограничения на места (70 на един извънградски път, 120 на част от магистралата).',wouldFail:'На истински изпит това би било неиздържан изпит.',mute:'Звук изкл.',unmute:'Звук вкл.'}
};
const F={
SPEED:{en:['Speeding','You were over the limit. Watch the signs and the zone you are in.'],de:['Zu schnell','Du warst über dem Tempolimit. Achte auf Schilder und Zone.'],fr:['Excès de vitesse','Vous dépassiez la limite. Surveillez les panneaux et la zone.'],bg:['Превишена скорост','Карахте над ограничението. Следете знаците и зоната.']},
SPEED_HIGH:{en:['Serious speeding','More than 10 km/h over the limit.'],de:['Erheblich zu schnell','Mehr als 10 km/h über dem Limit.'],fr:['Grand excès de vitesse','Plus de 10 km/h au-dessus de la limite.'],bg:['Значително превишена скорост','С повече от 10 км/ч над ограничението.']},
TOO_SLOW:{en:['Driving too slowly','You held up traffic without a reason.'],de:['Zu langsam','Ohne Grund den Verkehr behindert.'],fr:['Allure trop lente','Vous gêniez la circulation sans raison.'],bg:['Твърде бавно','Затруднявате движението без причина.']},
RED_LIGHT:{en:['Red light','You entered the junction on red.'],de:['Rotlicht missachtet','Bei Rot in die Kreuzung eingefahren.'],fr:['Feu rouge grillé','Vous êtes entré dans le carrefour au rouge.'],bg:['Червен светофар','Навлязохте в кръстовището на червено.']},
AMBER:{en:['Amber light','You could have stopped safely before the line.'],de:['Gelbe Ampel','Du hättest sicher vor der Haltlinie anhalten können.'],fr:['Feu orange','Vous pouviez vous arrêter avant la ligne.'],bg:['Жълт светофар','Можехте да спрете безопасно преди линията.']},
STOP:{en:['No full stop','At a STOP sign the wheels must stop completely at the line.'],de:['Stoppschild missachtet','Am Stoppschild müssen die Räder an der Haltlinie stillstehen.'],fr:['Stop non marqué','Au STOP, arrêt complet à la ligne.'],bg:['Неспиране на STOP','При знак STOP превозното средство трябва да спре напълно.']},
YIELD:{en:['Right of way ignored','Another road user had right of way.'],de:['Vorfahrt missachtet','Ein anderer Verkehrsteilnehmer hatte Vorfahrt.'],fr:['Refus de priorité','Un autre usager avait la priorité.'],bg:['Непропускане','Друг участник имаше предимство.']},
PED:{en:['Pedestrian at a zebra crossing','Let pedestrians on or waiting at the crossing go first.'],de:['Fußgänger am Zebrastreifen','Fußgängern am oder auf dem Zebrastreifen das Überqueren ermöglichen.'],fr:['Piéton au passage piéton','Laissez passer les piétons engagés ou qui attendent.'],bg:['Пешеходец на пътеката','Пропуснете пешеходците на или пред пешеходната пътека.']},
NO_IND:{en:['No indicator','Signal before you turn.'],de:['Nicht geblinkt','Vor dem Abbiegen rechtzeitig blinken.'],fr:['Clignotant oublié','Signalez avant de tourner.'],bg:['Без мигач','Подайте сигнал преди завиване.']},
WRONG_IND:{en:['Misleading indicator','Your indicator was on but you went straight.'],de:['Irreführend geblinkt','Blinker an, aber geradeaus gefahren.'],fr:['Clignotant trompeur','Clignotant allumé, mais vous êtes allé tout droit.'],bg:['Подвеждащ мигач','Мигачът беше включен, но продължихте направо.']},
LANE_NO_IND:{en:['Lane change without signalling','Indicate before changing lanes.'],de:['Spurwechsel ohne Blinken','Vor dem Fahrstreifenwechsel blinken.'],fr:['Changement de voie sans clignotant','Signalez avant de changer de voie.'],bg:['Смяна на лента без сигнал','Подайте сигнал преди смяна на лентата.']},
LEFT_LANE:{en:['Wrong side of the road','Keep to the right half of the road.'],de:['Falsche Straßenseite','Rechts fahren.'],fr:['Mauvais côté de la chaussée','Serrez à droite.'],bg:['Движение в лявата половина','Движете се в дясната половина на пътя.']},
ONCOMING:{en:['Endangered oncoming traffic','You were in the oncoming lane with traffic approaching.'],de:['Gegenverkehr gefährdet','Auf der Gegenfahrbahn trotz Gegenverkehr.'],fr:['Danger pour les véhicules en face','Vous étiez sur la voie opposée avec du trafic en face.'],bg:['Опасност за насрещните','Бяхте в насрещната лента при насрещно движение.']},
WRONG_WAY:{en:['Wrong-way driving','You drove on the opposite carriageway.'],de:['Falschfahrt','Auf der Gegenrichtungsfahrbahn gefahren.'],fr:['Circulation à contresens','Vous avez roulé sur la chaussée opposée.'],bg:['В насрещното платно','Карахте в платното за насрещно движение.']},
KEEP_RIGHT:{en:['Keep right','Use the right lane when it is free.'],de:['Rechtsfahrgebot','Den rechten Fahrstreifen benutzen, wenn er frei ist.'],fr:['Serrez à droite','Utilisez la voie de droite quand elle est libre.'],bg:['Дясна лента','Използвайте дясната лента, когато е свободна.']},
OVERTAKE_RIGHT:{en:['Overtaking on the right','On the motorway, overtake on the left only.'],de:['Rechts überholt','Auf der Autobahn nur links überholen.'],fr:['Dépassement par la droite','Sur autoroute, on dépasse par la gauche.'],bg:['Изпреварване отдясно','На магистралата се изпреварва само отляво.']},
DISTANCE:{en:['Following too closely','Keep at least a 2-second gap.'],de:['Zu dichter Abstand','Mindestens 2 Sekunden Abstand halten.'],fr:['Distance de sécurité','Gardez au moins 2 secondes d’écart.'],bg:['Малка дистанция','Пазете поне 2 секунди дистанция.']},
SEATBELT:{en:['Seatbelt not fastened','Fasten your seatbelt before moving off.'],de:['Nicht angeschnallt','Vor dem Anfahren anschnallen.'],fr:['Ceinture non bouclée','Bouclez votre ceinture avant de partir.'],bg:['Без колан','Поставете колана преди тръгване.']},
CURB:{en:['Kerb / pavement','You drove onto the kerb or the pavement.'],de:['Bordstein / Gehweg','Auf den Bordstein oder Gehweg gefahren.'],fr:['Trottoir','Vous êtes monté sur le trottoir.'],bg:['Бордюр / тротоар','Качихте се на бордюра или тротоара.']},
OFFROAD:{en:['Left the roadway','You drove off the road.'],de:['Fahrbahn verlassen','Von der Fahrbahn abgekommen.'],fr:['Sortie de chaussée','Vous avez quitté la route.'],bg:['Напускане на пътя','Излязохте от пътното платно.']},
COLLISION:{en:['Collision','You hit another vehicle.'],de:['Unfall','Mit einem Fahrzeug kollidiert.'],fr:['Collision','Vous avez percuté un véhicule.'],bg:['ПТП','Блъснахте друго превозно средство.']},
HIT_PED:{en:['Pedestrian hit','You hit a pedestrian.'],de:['Fußgänger angefahren','Einen Fußgänger erfasst.'],fr:['Piéton heurté','Vous avez heurté un piéton.'],bg:['Блъснат пешеходец','Блъснахте пешеходец.']},
CRASH_OBJ:{en:['Crash','You hit an obstacle.'],de:['Aufprall','Gegen ein Hindernis gefahren.'],fr:['Choc','Vous avez heurté un obstacle.'],bg:['Удар','Ударихте препятствие.']},
REVERSE_MW:{en:['Reversing on the motorway','Never reverse on a motorway.'],de:['Rückwärts auf der Autobahn','Auf der Autobahn niemals rückwärts fahren.'],fr:['Marche arrière sur autoroute','Jamais de marche arrière sur autoroute.'],bg:['Назад по магистрала','Никога не се движете назад по магистрала.']},
HARSH:{en:['Harsh braking','Anticipate and brake smoothly (eco & courtesy bonus).'],de:['Starkes Bremsen','Vorausschauend und sanft bremsen (Öko-Bonus).'],fr:['Freinage brusque','Anticipez et freinez en douceur (bonus éco-conduite).'],bg:['Рязко спиране','Предвиждайте и спирайте плавно (бонус).']}
};
// severity per country [de, fr, bg]: m minor, M major, S serious/eliminatory/dangerous, i info
const SEV={SPEED:['m','m','M'],SPEED_HIGH:['S','S','S'],TOO_SLOW:['m','m','m'],RED_LIGHT:['S','S','S'],AMBER:['m','m','M'],STOP:['S','S','S'],YIELD:['S','S','S'],PED:['S','S','S'],NO_IND:['m','m','M'],WRONG_IND:['m','m','m'],LANE_NO_IND:['m','m','m'],LEFT_LANE:['m','m','M'],ONCOMING:['S','S','S'],WRONG_WAY:['S','S','S'],KEEP_RIGHT:['m','m','M'],OVERTAKE_RIGHT:['S','S','M'],DISTANCE:['m','m','M'],SEATBELT:['m','m','M'],CURB:['m','m','M'],OFFROAD:['M','M','M'],COLLISION:['S','S','S'],HIT_PED:['S','S','S'],CRASH_OBJ:['S','S','S'],REVERSE_MW:['S','S','S'],HARSH:[null,'i',null]};
const FRCAT={SPEED:'speed',SPEED_HIGH:'speed',TOO_SLOW:'speed',RED_LIGHT:'signs',AMBER:'signs',STOP:'signs',YIELD:'inter',PED:'share',NO_IND:'comm',WRONG_IND:'comm',LANE_NO_IND:'comm',LEFT_LANE:'lane',ONCOMING:'lane',WRONG_WAY:'lane',KEEP_RIGHT:'lane',OVERTAKE_RIGHT:'lane',DISTANCE:'risk',SEATBELT:'install',CURB:'control',OFFROAD:'control',COLLISION:'risk',HIT_PED:'share',CRASH_OBJ:'control',REVERSE_MW:'risk',HARSH:'bonus'};
const CATS=[['install',2],['control',3],['signs',3],['inter',3],['speed',3],['lane',3],['comm',3],['share',3],['risk',3],['oral',3],['bonus',2]];
const CATN={install:{en:'Seating & safety',de:'Sitzposition & Sicherheit',fr:'Installation & sécurité',bg:'Подготовка и безопасност'},control:{en:'Vehicle control',de:'Fahrzeugbeherrschung',fr:'Maîtrise du véhicule',bg:'Управление на превозното средство'},signs:{en:'Signs & signals',de:'Zeichen & Ampeln',fr:'Signalisation',bg:'Знаци и светофари'},inter:{en:'Junctions & priority',de:'Kreuzungen & Vorfahrt',fr:'Intersections & priorités',bg:'Кръстовища и предимство'},speed:{en:'Choice of speed',de:'Geschwindigkeit',fr:'Adaptation de l’allure',bg:'Избор на скорост'},lane:{en:'Road position & lanes',de:'Fahrstreifenbenutzung',fr:'Placement & voies',bg:'Положение на пътя'},comm:{en:'Indicators',de:'Blinken',fr:'Communication',bg:'Сигнализиране'},share:{en:'Vulnerable road users',de:'Schwächere Verkehrsteilnehmer',fr:'Usagers vulnérables',bg:'Уязвими участници'},risk:{en:'Risk awareness',de:'Gefahrenbewusstsein',fr:'Conscience du risque',bg:'Оценка на риска'},oral:{en:'Checks & first aid (not simulated)',de:'Kontrollen & Erste Hilfe (nicht simuliert)',fr:'Vérifications & premiers secours (non simulé)',bg:'Проверки и първа помощ (не се симулира)'},bonus:{en:'Eco & courtesy bonus',de:'Öko- & Höflichkeitsbonus',fr:'Bonus éco-conduite & courtoisie',bg:'Бонус екология и любезност'}};
const SCORE={
de:{en:'German practical test (simplified): one serious fault — red light, ignoring right of way or a STOP sign, endangering others, more than 10 km/h too fast — ends the test at once. Minor faults add up: 1 point each (2 for a heavier one). 6 points, or the same mistake three times, means a fail.',de:'Deutsche Praxisprüfung (vereinfacht): Ein erheblicher Fehler — Rotlicht, Vorfahrt oder Stoppschild missachtet, Gefährdung, mehr als 10 km/h zu schnell — beendet die Prüfung sofort. Leichte Fehler summieren sich: je 1 Punkt (schwerere 2). Ab 6 Punkten oder bei dreimal demselben Fehler ist sie nicht bestanden.',fr:'Examen pratique allemand (simplifié) : une faute grave — feu rouge, refus de priorité ou de stop, mise en danger, plus de 10 km/h d’excès — arrête l’examen. Les fautes légères s’additionnent : 1 point (2 pour les plus lourdes). 6 points, ou trois fois la même erreur, et c’est l’échec.',bg:'Германски практически изпит (опростено): една опасна грешка — червен светофар, непропускане, неспиране на STOP, създаване на опасност, превишение с над 10 км/ч — прекратява изпита. Леките грешки се събират: по 1 точка (по-тежките 2). При 6 точки или три еднакви грешки изпитът е неиздържан.'},
fr:{en:'French practical test (ECE grid, simplified): 31 points across 11 skills. You need at least 20 and no eliminatory fault. A minor fault costs 1 point in its skill, a heavier one 2. Any dangerous error is eliminatory.',de:'Französische Praxisprüfung (ECE-Raster, vereinfacht): 31 Punkte in 11 Kompetenzen. Nötig sind mindestens 20 und kein eliminierender Fehler. Ein leichter Fehler kostet 1 Punkt in seiner Kompetenz, ein schwererer 2. Jeder gefährliche Fehler ist eliminierend.',fr:'Épreuve pratique française (grille ECE, simplifiée) : 31 points sur 11 compétences. Il faut au moins 20 points et aucune erreur éliminatoire. Une faute légère coûte 1 point dans sa compétence, une plus lourde 2. Toute erreur dangereuse est éliminatoire.',bg:'Френски практически изпит (таблица ECE, опростено): 31 точки в 11 умения. Нужни са поне 20 и никаква елиминираща грешка. Леката грешка отнема 1 точка от умението, по-тежката 2. Всяка опасна грешка е елиминираща.'},
bg:{en:'Bulgarian practical test (IAAA method): a minor error is 1 penalty point, a major error 3, a dangerous error 10. You pass with 9 points or fewer, of which no more than 6 come from major errors.',de:'Bulgarische Praxisprüfung (Methodik der IAAA): leichter Fehler 1 Strafpunkt, schwerer 3, gefährlicher 10. Bestanden mit höchstens 9 Punkten, davon höchstens 6 aus schweren Fehlern.',fr:'Épreuve pratique bulgare (méthode de l’IAAA) : erreur mineure 1 point de pénalité, grave 3, dangereuse 10. Réussite avec 9 points au plus, dont 6 au maximum issus d’erreurs graves.',bg:'Български практически изпит (методика на ИААА): второстепенна грешка — 1 наказателна точка, съществена — 3, опасна — 10. Изпитът е издържан при до 9 точки, от които не повече от 6 от съществени грешки.'}
};
const CO={
de:{i:0,lim:{A:{u:50,r:100,m:null},B:{u:50,r:100,m:null},C:{u:50,r:60,m:80},D:{u:50,r:80,m:80}},town:'Lindenfeld',ts:{bg:'#f6c400',fg:'#111',bd:'#111'},mw:'#1c5bb0',ra:true,zw:'ZONE'},
fr:{i:1,lim:{A:{u:50,r:80,m:110},B:{u:50,r:80,m:110},C:{u:50,r:80,m:90},D:{u:50,r:80,m:100}},town:'Saint-Aubin',ts:{bg:'#ffffff',fg:'#111',bd:'#d0102a'},mw:'#1c5bb0',ra:false,zw:'ZONE'},
bg:{i:2,lim:{A:{u:50,r:90,m:140},B:{u:50,r:90,m:140},C:{u:50,r:80,m:90},D:{u:50,r:80,m:100}},town:'Брезово',ts:{bg:'#ffffff',fg:'#111',bd:'#111'},mw:'#0b7a3b',ra:false,zw:'ЗОНА'}
};
const SPEC={
A:{acc:5.2,brake:9,vmax:55,wb:1.45,steer:.55,vk:13,len:2.1,wid:.8,aRev:0,vRev:0,cd:5.5,ch:2.1,mesh:'moto'},
B:{acc:3.4,brake:8.5,vmax:52,wb:2.9,steer:.6,vk:13,len:4.9,wid:1.86,aRev:2,vRev:5,cd:8,ch:2.8,mesh:'car'},
C:{acc:1.3,brake:6.5,vmax:25,wb:5.5,steer:.62,vk:9,len:10,wid:2.5,aRev:1,vRev:3,cd:16,ch:5.6,mesh:'truck'},
D:{acc:1.5,brake:6.5,vmax:27.8,wb:6,steer:.66,vk:9,len:12,wid:2.55,aRev:1,vRev:3,cd:17,ch:5.8,mesh:'bus'}
};

/* ================= settings & text ================= */
const S={cc:'de',lang:'en',cls:'B',mode:'exam',time:'night',route:'mix'};
Object.assign(T.en,{route:'Route',rMix:'Surprise',rTown:'City',rCountry:'Country',rMw:'Motorway',rFull:'Full exam'});
Object.assign(T.de,{route:'Strecke',rMix:'Zufall',rTown:'Stadt',rCountry:'Landstraße',rMw:'Autobahn',rFull:'Komplett'});
Object.assign(T.fr,{route:'Parcours',rMix:'Surprise',rTown:'Ville',rCountry:'Route',rMw:'Autoroute',rFull:'Complet'});
Object.assign(T.bg,{route:'Маршрут',rMix:'Случаен',rTown:'Град',rCountry:'Извънградски',rMw:'Магистрала',rFull:'Пълен'});
let saved=null;try{saved=localStorage.getItem('lr-set')}catch(e){}
if(saved){try{Object.assign(S,JSON.parse(saved))}catch(e){}}else{const nl=(navigator.language||'en').slice(0,2);if(T[nl])S.lang=nl}
const t=k=>(T[S.lang]&&T[S.lang][k])||T.en[k]||k;
const ft=c=>(F[c][S.lang]||F[c].en);
function applyText(){document.documentElement.lang=S.lang;document.querySelectorAll('[data-t]').forEach(el=>{el.textContent=t(el.dataset.t)});$('#startBtn span').textContent=t(S.mode==='exam'?'start':'startP');renderRules()}
function renderRules(){const L=CO[S.cc].lim[S.cls];const sign=(v,cls)=>`<b class="${cls||''}">${v}</b>`;
 const mw=L.m==null?sign('130','adv'):sign(L.m);
 let notes='';if(S.cc==='fr'&&(S.cls==='A'||S.cls==='B'))notes+=`<p class="small">${t('probNote')}</p>`;if(S.cc==='de'&&(S.cls==='A'||S.cls==='B'))notes+=`<p class="small">${t('deNote')}</p>`;
 $('#rules').innerHTML=`<h2>${t(S.cc)} · ${t(S.cls)}</h2><h3>${t('limits')}</h3><div class="lim"><div>${sign(L.u)}${t('urban')}</div><div>${sign(30)}${t('z30')}</div><div>${sign(L.r)}${t('rural')}</div><div>${mw}${t('motorway')}${L.m==null?' · '+t('noLimit'):''}</div></div>${notes}<p class="small">${t('postNote')}</p><h3>${t('scoring')}</h3><p>${SCORE[S.cc][S.lang]||SCORE[S.cc].en}</p><h3>${t('priority')}</h3><p>${t('prioText')}</p>`}
function bindSeg(id,key,cb){const el=$(id);const upd=()=>el.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===S[key]));el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S[key]=b.dataset.v;upd();try{localStorage.setItem('lr-set',JSON.stringify(S))}catch(er){}applyText();cb&&cb()});upd()}

/* ================= three setup ================= */
if(!window.THREE){document.body.insertAdjacentHTML('beforeend','<p style="position:fixed;inset:auto 0 40% 0;text-align:center;color:#fff">The 3D engine could not load. Check your connection and reload.</p>')}
const renderer=new THREE.WebGLRenderer({canvas:$('#gl'),antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
function linMat(m){if(!m||m.userData.lin)return;m.userData.lin=1;if(m.color)m.color.convertSRGBToLinear();if(m.emissive)m.emissive.convertSRGBToLinear();if(m.specular)m.specular.convertSRGBToLinear()}
function linearize(root){root.traverse(o=>{if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(linMat)})}
const L2=h=>new THREE.Color(h).convertSRGBToLinear();
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(62,1,0.3,2500);
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
addEventListener('resize',resize);resize();
const hemi=new THREE.HemisphereLight(0x8899cc,0x221a14,.4);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xaabbee,.3);sun.position.set(-300,500,200);scene.add(sun);
scene.fog=new THREE.Fog(0x0a1024,80,700);
const headL=new THREE.SpotLight(0xfff0d0,0,70,.55,.5,1.2);scene.add(headL);scene.add(headL.target);

const MAT={
asph:new THREE.MeshStandardMaterial({color:0x2c3038,roughness:.6,metalness:0,envMapIntensity:.55}),
side:new THREE.MeshLambertMaterial({color:0x8c8f98}),
grass:new THREE.MeshLambertMaterial({color:0x2f4a2c}),
mark:new THREE.MeshBasicMaterial({color:0xdedede}),
pole:new THREE.MeshLambertMaterial({color:0x5c6370}),
signBack:new THREE.MeshLambertMaterial({color:0x7b818c}),
dark:new THREE.MeshLambertMaterial({color:0x15171c}),
glass:new THREE.MeshLambertMaterial({color:0x1d2a3e}),
head:new THREE.MeshBasicMaterial({color:0xfff6d8}),
lampHead:new THREE.MeshBasicMaterial({color:0xffd7a0}),
rail:new THREE.MeshLambertMaterial({color:0xb6bcc6}),
roof:new THREE.MeshStandardMaterial({color:0x3a3d42,roughness:.9})
};
const TL=new THREE.TextureLoader();
function ptex(key,srgb,rep){const t=TL.load(ASSETS[key]);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;if(srgb)t.encoding=THREE.sRGBEncoding;if(rep)t.repeat.set(rep,rep);return t}
MAT.asph.map=ptex('asph',1);MAT.asph.normalMap=ptex('asphN');MAT.asph.roughnessMap=ptex('asphR');MAT.asph.normalScale.set(.8,.8);MAT.asph.color.setHex(0x8e8e8e);MAT.asph.roughness=1;
MAT.side=new THREE.MeshStandardMaterial({map:ptex('pave',1),normalMap:ptex('paveN'),color:0xffffff,roughness:.85});MAT.side.userData.env=1;
MAT.grass=new THREE.MeshStandardMaterial({map:ptex('grass',1,700),color:0xb8c4a8,roughness:.95});
MAT.asphD=MAT.asph.clone();MAT.asphD.side=THREE.DoubleSide;
function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const tx=new THREE.CanvasTexture(c);tx.anisotropy=4;tx.encoding=THREE.sRGBEncoding;return tx}
const glowTex=canvasTex(128,128,(g,w)=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,200,130,.8)');r.addColorStop(.5,'rgba(255,170,90,.26)');r.addColorStop(1,'rgba(255,160,80,0)');g.fillStyle=r;g.fillRect(0,0,w,w)});
const glowMat=new THREE.MeshBasicMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});

/* ================= road network ================= */
const nodes=[],edges=[];
function addNode(x,z,town){const n={id:nodes.length,x,z,town,arms:[null,null,null,null],ctl:['none','none','none','none'],H:0,kind:'bend',lo:0};nodes.push(n);return n}
function dirIdx(ux,uz){return Math.abs(ux)>Math.abs(uz)?(ux>0?0:2):(uz>0?1:3)}
function addEdge(a,b,o){o=o||{};const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);const e={id:edges.length,a,b,len,ux:dx/len,uz:dz/len,zone:o.zone||'u',lanes:o.lanes||1,median:o.median||0,posted:o.posted||0,cross:[]};e.half=e.median/2+e.lanes*LW;const d=dirIdx(e.ux,e.uz);a.arms[d]=e;b.arms[(d+2)%4]=e;edges.push(e);return e}
const G=[];for(let i=0;i<5;i++){G[i]=[];for(let j=0;j<5;j++)G[i][j]=addNode(i*SP,j*SP,true)}
const N1=addNode(200,-400),M1=addNode(800,-400),Ma=addNode(800,0),Mb=addNode(800,400),M2=addNode(800,800),S1=addNode(200,800);
const z30=(i,j)=>(i<=1&&j<=1)||(i<=1&&j>=3);
for(let i=0;i<5;i++)for(let j=0;j<5;j++){if(i<4)addEdge(G[i][j],G[i+1][j],{zone:z30(i,j)&&z30(i+1,j)&&j!==2?'z30':'u'});if(j<4)addEdge(G[i][j],G[i][j+1],{zone:z30(i,j)&&z30(i,j+1)?'z30':'u'})}
addEdge(G[2][0],N1,{zone:'r'});addEdge(N1,M1,{zone:'r',posted:70});
const MW={zone:'m',lanes:2,median:3};
addEdge(M1,Ma,MW);addEdge(Ma,Mb,Object.assign({posted:120},MW));addEdge(Mb,M2,MW);
addEdge(M2,S1,{zone:'r'});addEdge(S1,G[2][4],{zone:'r'});
const W1=addNode(-400,200),W2=addNode(-400,-400);addEdge(G[0][2],W1,{zone:'r'});addEdge(W1,W2,{zone:'r'});addEdge(W2,N1,{zone:'r',posted:80});
const LIGHTS=new Set([G[2][2].id,G[3][1].id]),STOPS=new Set([G[1][2].id,G[2][1].id]);
for(const n of nodes){const deg=n.arms.filter(Boolean).length;n.deg=deg;n.kind=deg>=3?'junction':'bend';
 const mh=Math.max(...n.arms.filter(Boolean).map(e=>e.half));
 const perp=deg===2&&!((n.arms[0]&&n.arms[2])||(n.arms[1]&&n.arms[3]));
 n.H=n.town?11:mh+(perp?28:deg>=3?10:0);n.perp=perp;n.lo=Math.random()*40;
 if(perp&&!n.town){const ds=[0,1,2,3].filter(d=>n.arms[d]);const [d1,d2]=ds;n.curve=[];for(let i=0;i<=24;i++){const u=i/24,a=(1-u)*(1-u),b=2*u*(1-u),c=u*u;const x0=n.x+AV[d1][0]*n.H,z0=n.z+AV[d1][1]*n.H,x2=n.x+AV[d2][0]*n.H,z2=n.z+AV[d2][1]*n.H;n.curve.push({x:a*x0+b*n.x+c*x2,z:a*z0+b*n.z+c*z2,h:n.arms[d1].half*(1-u)+n.arms[d2].half*u})}}
 if(n.kind==='junction'){const pr=n.z===200,pc=n.x===200;for(let d=0;d<4;d++){if(!n.arms[d])continue;
  if(LIGHTS.has(n.id))n.ctl[d]='light';else if(pr||pc){const along=(d%2===0&&pr)||(d%2===1&&pc);n.ctl[d]=along?'prio':(STOPS.has(n.id)?'stop':'yield')}else n.ctl[d]='none'}}}
const other=(e,n)=>e.a===n?e.b:e.a;
const armOf=(n,m)=>{for(let d=0;d<4;d++){const e=n.arms[d];if(e&&other(e,n)===m)return d}return -1};
const edgeBetween=(n,m)=>{const d=armOf(n,m);return d<0?null:n.arms[d]};
const turnOf=(a,b)=>b===(a+2)%4?'S':b===(a+3)%4?'R':b===(a+1)%4?'L':'U';
// crossings
for(const [p,q] of [[G[0][2],G[1][2]],[G[2][1],G[2][2]],[G[3][2],G[4][2]],[G[2][3],G[2][4]],[G[1][0],G[1][1]],[G[3][3],G[4][3]],[G[3][0],G[4][0]],[G[0][3],G[1][3]]]){const e=edgeBetween(p,q);const s=e.len/2;e.cross.push({e,s,x:e.a.x+e.ux*s,z:e.a.z+e.uz*s,rx:-e.uz,rz:e.ux,L:e.half+1.8,peds:[],next:rnd(1,6)})}
const crossings=edges.flatMap(e=>e.cross);

function limitFor(e,cls){const L=CO[S.cc].lim[cls];let b=e.zone==='u'?L.u:e.zone==='z30'?Math.min(30,L.u):e.zone==='r'?L.r:L.m;if(e.posted)b=b==null?e.posted:Math.min(b,e.posted);return b}

/* traffic lights */
function lightState(n,arm,tm){const ra=CO[S.cc].ra?1.2:0,Gt=12,Y=3,AR=2,half=ra+Gt+Y+AR,cyc=2*half;const t0=(tm+n.lo)%cyc;let l=arm%2===0?t0:(t0+half)%cyc;
 if(l<ra)return{st:'RY',age:l};l-=ra;if(l<Gt)return{st:'G',age:l};l-=Gt;if(l<Y)return{st:'Y',age:l};return{st:'R',age:l-Y}}

/* path geometry inside a junction (for conflicts and AI) */
function laneLat(e,lane){return e.median/2+(lane+.5)*LW}
function bnd(n,arm,out,lane){// point at node boundary on arm, either incoming (out=false) or outgoing lane
 const e=n.arms[arm],v=AV[arm];const L=laneLat(e,lane||0);
 // direction of travel: incoming travels -v, outgoing travels +v ; right of d=(-dz,dx)
 const d=out?v:[-v[0],-v[1]];const r=[-d[1],d[0]];return{x:n.x+v[0]*n.H+r[0]*L,z:n.z+v[1]*n.H+r[1]*L,d}}
function bez(n,inA,outA,laneIn,laneOut){const p0=bnd(n,inA,false,laneIn),p2=bnd(n,outA,true,laneOut);let c;
 if(turnOf(inA,outA)==='S'||inA===outA)c={x:(p0.x+p2.x)/2,z:(p0.z+p2.z)/2};else{const k=(p2.x-p0.x)*p0.d[0]+(p2.z-p0.z)*p0.d[1];c={x:p0.x+p0.d[0]*k,z:p0.z+p0.d[1]*k}}
 let len=0,px=p0.x,pz=p0.z;for(let i=1;i<=12;i++){const u=i/12,a=(1-u)*(1-u),b=2*u*(1-u),cc=u*u;const x=a*p0.x+b*c.x+cc*p2.x,z=a*p0.z+b*c.z+cc*p2.z;len+=Math.hypot(x-px,z-pz);px=x;pz=z}
 return{p0,c,p2,len}}
function bezAt(B,u){const a=(1-u)*(1-u),b=2*u*(1-u),c=u*u;const x=a*B.p0.x+b*B.c.x+c*B.p2.x,z=a*B.p0.z+b*B.c.z+c*B.p2.z;const dx=2*(1-u)*(B.c.x-B.p0.x)+2*u*(B.p2.x-B.c.x),dz=2*(1-u)*(B.c.z-B.p0.z)+2*u*(B.p2.z-B.c.z);const l=Math.hypot(dx,dz)||1;return{x,z,fx:dx/l,fz:dz/l}}
const conflictCache=new Map();
function fixOut(n,a,o){if(o>=0&&n.arms[o])return o;for(const d of[(a+2)%4,(a+3)%4,(a+1)%4,a])if(n.arms[d])return d;return a}
function conflict(n,a1,o1,a2,o2){if(a1<0||a2<0||!n.arms[a1]||!n.arms[a2])return false;o1=fixOut(n,a1,o1);o2=fixOut(n,a2,o2);if(a1===a2)return false;if(o1===o2)return true;const k=n.id+':'+a1+o1+a2+o2;if(conflictCache.has(k))return conflictCache.get(k);
 const B1=bez(n,a1,o1,0,0),B2=bez(n,a2,o2,0,0);let hit=false;for(let i=0;i<=14&&!hit;i++){const p=bezAt(B1,i/14);for(let j=0;j<=14;j++){const q=bezAt(B2,j/14);if(Math.hypot(p.x-q.x,p.z-q.z)<2.6){hit=true;break}}}
 conflictCache.set(k,hit);return hit}
const rank=c=>c==='prio'?2:(c==='yield'||c==='stop')?0:1;
function mustYield(n,myA,myO,oA,oO){if(n.kind!=='junction'||oA===myA||oA<0||myA<0)return false;oO=fixOut(n,oA,oO);myO=fixOut(n,myA,myO);
 if(!conflict(n,myA,myO,oA,oO))return false;const myT=turnOf(myA,myO),oT=turnOf(oA,oO),opp=oA===(myA+2)%4;
 if(n.ctl[myA]==='light')return myT==='L'&&opp&&oT!=='L';
 const rm=rank(n.ctl[myA]),ro=rank(n.ctl[oA]);if(rm<ro)return true;if(rm>ro)return false;
 if(oA===(myA+3)%4)return true;if(opp&&myT==='L'&&oT!=='L')return true;return false}

/* ================= drivable surface ================= */
function classify(x,z){
 for(const n of nodes){const dx=x-n.x,dz=z-n.z;if(Math.abs(dx)<=n.H&&Math.abs(dz)<=n.H){
  if(n.curve){const C=n.curve;for(let i=0;i<C.length-1;i++){const A=C[i],B=C[i+1],vx=B.x-A.x,vz=B.z-A.z,l2=vx*vx+vz*vz;const u=clamp(((x-A.x)*vx+(z-A.z)*vz)/l2,0,1);if(Math.hypot(x-A.x-vx*u,z-A.z-vz*u)<=A.h+1.2)return'road'}continue}
  if(!n.town&&n.kind==='junction'){const ah=Math.max(...n.arms.filter(Boolean).map(e=>e.half))+1,ax=Math.abs(dx),az=Math.abs(dz),aX=n.arms[dx>=0?0:2],aZ=n.arms[dz>=0?1:3];
   if(ax<=ah&&az<=ah)return'road';if(az<=ah&&aX)return'road';if(ax<=ah&&aZ)return'road';if(aX&&aZ&&Math.hypot(ax-n.H,az-n.H)>n.H-ah)return'road';continue}
  if(!n.town){for(let d=0;d<4;d++){const e=n.arms[d];if(!e)continue;const al=dx*AV[d][0]+dz*AV[d][1],pp=Math.abs(dx*AV[d][1]-dz*AV[d][0]);if(al>=-e.half-2&&pp<=e.half+2.5)return'road'}continue}
  const ah=LW,ax=Math.abs(dx),az=Math.abs(dz),aX=n.arms[dx>=0?0:2],aZ=n.arms[dz>=0?1:3];
  if(ax<=ah&&az<=ah)return'road';if(az<=ah)return aX?'road':'side';if(ax<=ah)return aZ?'road':'side';
  return(aX&&aZ&&Math.hypot(ax-n.H,az-n.H)>n.H-ah)?'road':'side'}}
 for(const e of edges){const px=x-e.a.x,pz=z-e.a.z,al=px*e.ux+pz*e.uz;if(al<-1||al>e.len+1)continue;const pp=Math.abs(-px*e.uz+pz*e.ux);
  if(e.median&&pp<e.median/2-.4)return'wall';if(pp<=e.half+.15)return'road';if(e.zone==='m'&&pp<=e.half+2.5)return'wall'}
 if(x>-9.5&&x<409.5&&z>-9.5&&z<409.5){const bi=Math.floor(x/SP),bj=Math.floor(z/SP);if(bi>=0&&bi<4&&bj>=0&&bj<4){const lx=x-bi*SP,lz=z-bj*SP;if(lx>8&&lx<92&&lz>8&&lz<92)return'wall'}return'side'}
 return'grass'}

/* ================= world building ================= */
const world=new THREE.Group();scene.add(world);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(5000,5000),MAT.grass);ground.rotation.x=-Math.PI/2;ground.position.y=-.02;world.add(ground);
function plane(w,l,mat,x,y,z,ry){const pg=new THREE.PlaneGeometry(w,l);{const P=pg.attributes.position,U=pg.attributes.uv;for(let i=0;i<P.count;i++)U.setXY(i,(P.getX(i)+x)/7,(P.getY(i)-z)/7)}const m=new THREE.Mesh(pg,mat);m.rotation.x=-Math.PI/2;m.rotation.z=ry||0;m.position.set(x,y,z);world.add(m);return m}
plane(407,407,MAT.asph,200,0,200);
for(const e of edges){if(e.a.town&&e.b.town)continue;const mx=(e.a.x+e.b.x)/2,mz=(e.a.z+e.b.z)/2;const horiz=Math.abs(e.ux)>.5;plane(horiz?e.len:e.half*2,horiz?e.half*2:e.len,MAT.asph,mx,.01,mz)}
for(const n of nodes){if(!n.curve)continue;const C=n.curve,pos=[],idx=[];for(let i=0;i<C.length;i++){const A=C[Math.max(0,i-1)],B=C[Math.min(C.length-1,i+1)];let tx=B.x-A.x,tz=B.z-A.z;const l=Math.hypot(tx,tz);tx/=l;tz/=l;const nx=-tz,nz=tx;pos.push(C[i].x+nx*C[i].h,.012,C[i].z+nz*C[i].h,C[i].x-nx*C[i].h,.012,C[i].z-nz*C[i].h);if(i>0){const k=i*2;idx.push(k-2,k-1,k,k-1,k+1,k)}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));{const U=[];for(let i=0;i<pos.length;i+=3)U.push(pos[i]/7,pos[i+2]/7);g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2))}g.setIndex(idx);g.computeVertexNormals();const rm=new THREE.Mesh(g,MAT.asphD);world.add(rm)}
for(const n of nodes){if(n.town||n.curve)continue;const mh=Math.max(...n.arms.filter(Boolean).map(e=>e.half));
 for(let d=0;d<4;d++){const e=n.arms[d];if(!e)continue;const v=AV[d];const L=n.H+mh;const cx=n.x+v[0]*(n.H-mh)/2,cz=n.z+v[1]*(n.H-mh)/2;plane(d%2===0?L:e.half*2,d%2===0?e.half*2:L,MAT.asph,cx,.012,cz)}
 if(n.kind==='junction'){const H=n.H,ah=mh;for(const [sx,sz] of [[1,1],[1,-1],[-1,1],[-1,-1]]){if(!n.arms[sx>0?0:2]||!n.arms[sz>0?1:3])continue;const sh=new THREE.Shape();sh.moveTo(0,0);sh.lineTo(H,0);sh.lineTo(H,ah);sh.absarc(H,H,H-ah,-Math.PI/2,-Math.PI,true);sh.lineTo(0,H);sh.lineTo(0,0);
  const g=new THREE.ShapeGeometry(sh,12);const P2=g.attributes.position,U=g.attributes.uv;for(let i=0;i<P2.count;i++){const X=n.x+sx*P2.getX(i),Z=n.z+sz*P2.getY(i);P2.setXYZ(i,X,.011,Z);U.setXY(i,X/7,-Z/7)}g.computeVertexNormals();const m=new THREE.Mesh(g,MAT.asphD);world.add(m)}}}
// sidewalks / blocks with rounded corners
function rrShape(w,h,r){const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.absarc(x+w-r,y+r,r,-Math.PI/2,0);s.lineTo(x+w,y+h-r);s.absarc(x+w-r,y+h-r,r,0,Math.PI/2);s.lineTo(x+r,y+h);s.absarc(x+r,y+h-r,r,Math.PI/2,Math.PI);s.lineTo(x,y+r);s.absarc(x+r,y+r,r,Math.PI,Math.PI*1.5);return s}
const blockGeo=new THREE.ExtrudeGeometry(rrShape(SP-2*LW,SP-2*LW,11-LW),{depth:.15,bevelEnabled:false,curveSegments:6});blockGeo.rotateX(-Math.PI/2);
{const U=blockGeo.attributes.uv;for(let i=0;i<U.count;i++)U.setXY(i,U.getX(i)/3,U.getY(i)/3)}
for(let i=0;i<4;i++)for(let j=0;j<4;j++){const m=new THREE.Mesh(blockGeo,MAT.side);m.position.set(i*SP+SP/2,0,j*SP+SP/2);world.add(m)}
function box(w,h,l,mat,x,y,z,parent){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,l),mat);m.position.set(x,y,z);(parent||world).add(m);return m}
box(203.5-(-9.5)-7,.15,6,MAT.side,(-9.5+196.5)/2,.075,-6.5);box(409.5-203.5,.15,6,MAT.side,(203.5+409.5)/2,.075,-6.5);
box(196.5+9.5,.15,6,MAT.side,(-9.5+196.5)/2,.075,406.5);box(409.5-203.5,.15,6,MAT.side,(203.5+409.5)/2,.075,406.5);
box(6,.15,419,MAT.side,-6.5,.075,200);box(6,.15,419,MAT.side,406.5,.075,200);
// (buildings are generated after the helpers below)
// instanced helpers
const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_p=new THREE.Vector3(),_s=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0);
function inst(geo,mat,list){const im=new THREE.InstancedMesh(geo,mat,Math.max(1,list.length));list.forEach((it,i)=>{_p.set(it[0],it[1],it[2]);_q.setFromAxisAngle(_up,it[3]||0);_s.set(it[4]||1,it[5]||1,it[6]||1);_m.compose(_p,_q,_s);im.setMatrixAt(i,_m)});im.count=list.length;im.instanceMatrix.needsUpdate=true;world.add(im);return im}
// markings
const marks=[];
function mk(x,z,w,l,ry){marks.push([x,.03,z,ry,w,1,l])}
function lineAlong(e,lat,s0,s1,dash,gap,w){const ry=Math.atan2(e.ux,e.uz),rx=-e.uz,rz=e.ux;if(!dash){const s=(s0+s1)/2;mk(e.a.x+e.ux*s+rx*lat,e.a.z+e.uz*s+rz*lat,w,s1-s0,ry);return}for(let s=s0;s+dash<=s1;s+=dash+gap){const c=s+dash/2;mk(e.a.x+e.ux*c+rx*lat,e.a.z+e.uz*c+rz*lat,w,dash,ry)}}
for(const e of edges){const s0=e.a.H,s1=e.len-e.b.H;
 if(e.zone==='m'){for(const sg of[1,-1]){lineAlong(e,sg*(e.median/2+.25),s0,s1,0,0,.15);lineAlong(e,sg*(e.half-.25),s0,s1,0,0,.15);lineAlong(e,sg*(e.median/2+LW),s0,s1,6,12,.15)}}
 else{lineAlong(e,0,s0,s1,3,6,.13);if(e.zone==='r'){lineAlong(e,e.half-.2,s0,s1,0,0,.15);lineAlong(e,-e.half+.2,s0,s1,0,0,.15)}}
 for(const c of e.cross){for(let l=-e.half+.5;l<e.half;l+=1){mk(c.x+c.rx*l,c.z+c.rz*l,.5,3,Math.atan2(e.ux,e.uz))}}}
for(const n of nodes){if(n.kind!=='junction')continue;for(let d=0;d<4;d++){const e=n.arms[d];if(!e)continue;const c=n.ctl[d];if(c==='none'||c==='prio')continue;
 const v=AV[d],din=[-v[0],-v[1]],r=[-din[1],din[0]];const bx=n.x+v[0]*(n.H-.3),bz=n.z+v[1]*(n.H-.3),ry=Math.atan2(din[0],din[1])+Math.PI/2;
 if(c==='yield'){for(let l=.4;l<e.half;l+=.9)mk(bx+r[0]*l,bz+r[1]*l,.5,.3,ry)}else mk(bx+r[0]*e.half/2,bz+r[1]*e.half/2,.5,e.half,ry)}}
for(const n of nodes){if(!n.curve)continue;const C=n.curve;for(let i=0;i<C.length-1;i++){const A=C[i],B=C[i+1],mx=(A.x+B.x)/2,mz=(A.z+B.z)/2,l=Math.hypot(B.x-A.x,B.z-A.z),tx=(B.x-A.x)/l,tz=(B.z-A.z)/l,ry=Math.atan2(tx,tz),h=(A.h+B.h)/2;for(const sg of[1,-1])mk(mx-tz*sg*(h-.25),mz+tx*sg*(h-.25),.15,l+.1,ry);if(i%2===0&&h<5)mk(mx,mz,.13,l*.8,ry)}}
const markGeo=new THREE.PlaneGeometry(1,1);markGeo.rotateX(-Math.PI/2);inst(markGeo,MAT.mark,marks);
// lamps, glows
const poles=[],heads=[],glows=[];
for(const e of edges){if(!(e.a.town&&e.b.town))continue;for(let s=e.a.H+6;s<e.len-e.b.H-3;s+=28)for(const sg of[1,-1]){const lat=sg*(e.half+1.3),x=e.a.x+e.ux*s-e.uz*lat,z=e.a.z+e.uz*s+e.ux*lat;
 poles.push([x,3.2,z]);const hx=x+e.uz*sg*1.2,hz=z-e.ux*sg*1.2;heads.push([hx,6.4,hz,Math.atan2(e.ux,e.uz)]);glows.push([hx,.05,hz,0,16,1,16])}}
inst(new THREE.CylinderGeometry(.09,.12,6.4,6),MAT.pole,poles);inst(new THREE.BoxGeometry(.6,.18,1.1),MAT.lampHead,heads);
const glowGeo=new THREE.PlaneGeometry(1,1);glowGeo.rotateX(-Math.PI/2);const glowIM=inst(glowGeo,glowMat,glows);
// trees
const trees=[];
function tryTree(x,z){if(classify(x,z)!=='grass')return;for(const e of edges){if(e.zone==='u'||e.zone==='z30')continue;const px=x-e.a.x,pz=z-e.a.z,al=px*e.ux+pz*e.uz;if(al>-15&&al<e.len+15&&Math.abs(-px*e.uz+pz*e.ux)<e.half+(e.zone==='m'?9:5))return}if(x>-20&&x<420&&z>-20&&z<420)return;const s=rnd(.8,1.5);trees.push([x,0,z,0,s,s,s])}
for(const e of edges){if(e.zone!=='r'&&e.zone!=='m')continue;for(let s=10;s<e.len-10;s+=rnd(6,14))for(const sg of[1,-1]){if(Math.random()<.45)continue;const lat=sg*(e.half+rnd(e.zone==='m'?10:6,40));tryTree(e.a.x+e.ux*s-e.uz*lat,e.a.z+e.uz*s+e.ux*lat)}}
for(let k=0;k<500;k++)tryTree(rnd(-500,1100),rnd(-700,1100));
setTimeout(()=>plantTrees(trees.map(t=>{const k=(t[5]||1)*1.15;return [t[0],0,t[2],t[3]||Math.random()*6,k,k*1.1,k]})),0);
// motorway barriers
for(const e of edges){if(e.zone!=='m')continue;const s0=e.a.H,s1=e.len-e.b.H,s=(s0+s1)/2,cx=e.a.x+e.ux*s,cz=e.a.z+e.uz*s;const ry=Math.atan2(e.ux,e.uz);
 const mm=box(.5,.9,s1-s0,MAT.rail,cx,.45,cz);mm.rotation.y=ry;for(const sg of[1,-1]){const b=box(.25,.7,s1-s0,MAT.rail,cx-e.uz*sg*(e.half+.5),.35,cz+e.ux*sg*(e.half+.5));b.rotation.y=ry}}

// buildings: facades generated from real photo textures (Poly Haven, CC0)
const bMats=[];
function mergeByMat(parts,nm){const buckets=[...Array(nm)].map(()=>({P:[],N:[],U:[]}));
 for(const [geo,map,mtx] of parts){const g=geo.clone().applyMatrix4(mtx);const ng=g.index?g.toNonIndexed():g;const p=ng.attributes.position.array,n=ng.attributes.normal.array,u=ng.attributes.uv.array;
  const groups=g.groups.length?g.groups:[{start:0,count:(g.index?g.index.count:p.length/3),materialIndex:0}];
  for(const gr of groups){const b=buckets[map[gr.materialIndex]];for(let v=gr.start;v<gr.start+gr.count;v++){b.P.push(p[v*3],p[v*3+1],p[v*3+2]);b.N.push(n[v*3],n[v*3+1],n[v*3+2]);b.U.push(u[v*2],u[v*2+1])}}}
 const out=new THREE.BufferGeometry();const P=[],N=[],U=[];let off=0;buckets.forEach((b,i)=>{if(!b.P.length)return;P.push(...b.P);N.push(...b.N);U.push(...b.U);out.addGroup(off,b.P.length/3,i);off+=b.P.length/3});
 out.setAttribute('position',new THREE.Float32BufferAttribute(P,3));out.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));out.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));return out}
// ===== NYC photo facades (Wikimedia Commons, credits in CREDITS) =====
function boxUVf(w,h,d,side){const g=new THREE.BoxGeometry(w,h,d);const uv=g.attributes.uv;const fw=[d,d,w,w,w,w],fh=[h,h,d,d,h,h];
 for(let f=0;f<6;f++)for(let k=0;k<4;k++){const i=f*4+k;if(f===5)continue;if(f<2&&side){uv.setXY(i,uv.getX(i)*Math.min(1,d/w),uv.getY(i));continue}uv.setXY(i,uv.getX(i)*fw[f]/6,uv.getY(i)*fh[f]/6)}return g}
function buildCity(){
 const tl=new THREE.TextureLoader();const T=(k,s)=>{const t=tl.load(ASSETS[k]);t.anisotropy=8;if(s)t.encoding=THREE.sRGBEncoding;return t};
 const night=S.time==='night';
 const facM=FACADES.map((f,i)=>{const key=f.shop?'shop':'fac'+(i);const m=new THREE.MeshStandardMaterial({map:T(f.shop?'shop':'fac'+i,1),emissive:0xffffff,emissiveMap:T(f.shop?'shopE':'facE'+i,1),emissiveIntensity:night?1:0,roughness:.82,metalness:0,envMap:ENV,envMapIntensity:.35});m.userData.env=1;m.userData.photo=1;bMats.push(m);return m});
 const sideT=T('wallC',1);sideT.wrapS=sideT.wrapT=THREE.RepeatWrapping;
 const sideM=new THREE.MeshStandardMaterial({map:sideT,color:0xb9a597,roughness:.9});sideM.userData.photo=1;bMats.push(sideM);
 const mats=[...facM,sideM,MAT.roof];const SI=facM.length,RI=SI+1,SHOP=FACADES.findIndex(f=>f.shop);
 const bodies=FACADES.map((f,i)=>i).filter(i=>!FACADES[i].shop);const parts=[];
 window.__cityB=[];
 const add=(cx,cz,w,ry,fi)=>{const f=FACADES[fi];const D=14;let y=.15;const sc=w/f.w;const rec={cx,cz,w,ry,fi,D,y0:y,shop:0,h:0};window.__cityB.push(rec);
  if(f.kind==='upper'||f.kind==='low'&&Math.random()<.5){rec.shop=4.6;const sh=FACADES[SHOP].h*(w/FACADES[SHOP].w>1.3?1:w/FACADES[SHOP].w>0.6?w/FACADES[SHOP].w:1);const hh=4.6;
   parts.push([boxUVf(w,hh,D,1),[SHOP,SHOP,RI,RI,SI,SHOP],mtx(cx,y+hh/2,cz,0,ry,0)]);y+=hh}
  const h=f.h*sc;rec.h=h;parts.push([boxUVf(w,h,D,1),[fi,fi,RI,RI,SI,fi],mtx(cx,y+h/2,cz,0,ry,0)]);y+=h;
  parts.push([boxUVf(w+.25,.45,D+.25),[SI,SI,RI,RI,SI,SI],mtx(cx,y+.2,cz,0,ry,0)])};
 const pickFit=rem=>{const c=bodies.filter(i=>FACADES[i].w*.8<=rem);return c.length?pick(c):null};
 const run=(len,place)=>{let s=0;while(len-s>5){let fi=pickFit(len-s);let w;if(fi==null){fi=bodies.reduce((a,b)=>FACADES[a].w<FACADES[b].w?a:b);w=len-s}else{w=Math.min(FACADES[fi].w*rnd(.88,1.1),len-s);if(len-s-w<8)w=len-s}place(s,w,fi);s+=w}};
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){const b0x=i*SP+8.6,b1x=(i+1)*SP-8.6,b0z=j*SP+8.6,b1z=(j+1)*SP-8.6,D=14;
  run(b1x-b0x,(s,w,fi)=>add(b0x+s+w/2,b0z+D/2,w,0,fi));
  run(b1x-b0x,(s,w,fi)=>add(b1x-s-w/2,b1z-D/2,w,Math.PI,fi));
  run(b1z-b0z-2*D,(s,w,fi)=>add(b0x+D/2,b1z-D-s-w/2,w,Math.PI/2,fi));
  run(b1z-b0z-2*D,(s,w,fi)=>add(b1x-D/2,b0z+D+s+w/2,w,-Math.PI/2,fi))}
 const city=new THREE.Mesh(mergeByMat(parts,mats.length),mats);city.name='city';world.add(city);applyPhotoTime()}
function applyPhotoTime(){const n=S.time==='night';for(const m of bMats)if(m.userData.photo){m.color.setScalar(n?.3:1);if(m.emissiveMap)m.emissiveIntensity=n?1:0}}
// ===== trees: bark + real-leaf foliage cards (Poly Haven CC0 scans) =====
let TREE=null;
function treeGeo(seed){let sd=seed;const R=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
 const trunkParts=[],cards=[];
 const limb=(x0,y0,z0,x1,y1,z1,r0,r1)=>{const v=new THREE.Vector3(x1-x0,y1-y0,z1-z0);const L=v.length();const g=new THREE.CylinderGeometry(r1,r0,L,7,1,true);g.translate(0,L/2,0);const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());const m=new THREE.Matrix4().compose(new THREE.Vector3(x0,y0,z0),q,new THREE.Vector3(1,1,1));
  const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2,uv.getY(i)*L/1.5);trunkParts.push([g,[0],m])};
 const H=3.4;limb(0,0,0,0,H,0,.2,.15);
 const tips=[];const nb=5;for(let b=0;b<nb;b++){const a=b/nb*Math.PI*2+R()*.8,up=1.6+R()*1.6,out=1.3+R()*1.1;const x=Math.cos(a)*out,z=Math.sin(a)*out;limb(0,H-.3+R()*.4,0,x,H+up,z,.11,.05);tips.push([x,H+up,z]);
  const a2=a+(R()-.5)*1.2;limb(x*.6,H+up*.6,z*.6,x+Math.cos(a2)*1.1,H+up+.9+R()*.6,z+Math.sin(a2)*1.1,.05,.025);tips.push([x+Math.cos(a2)*1.1,H+up+.9,z+Math.sin(a2)*1.1])}
 tips.push([0,H+3.4,0]);const C=new THREE.Vector3(0,H+2.4,0);
 const P=[],N=[],U=[],I=[];let vi=0;
 for(const t of tips)for(let k=0;k<10;k++){const c=new THREE.Vector3(t[0]+(R()-.5)*1.8,t[1]+(R()-.5)*1.4,t[2]+(R()-.5)*1.8);const s=1.5+R()*.9;
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(R()*Math.PI,R()*Math.PI*2,R()*Math.PI));const half=s/2;
  const crn=[[-1,-1],[1,-1],[1,1],[-1,1]];for(const [a,b] of crn){const p=new THREE.Vector3(a*half,b*half,0).applyQuaternion(q).add(c);P.push(p.x,p.y,p.z);const n=p.clone().sub(C).normalize();N.push(n.x,n.y,n.z);U.push((a+1)/2,(b+1)/2)}
  I.push(vi,vi+1,vi+2,vi,vi+2,vi+3);vi+=4}
 const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(P,3));lg.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));lg.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));lg.setIndex(I);
 return {trunk:mergeByMat(trunkParts,1),leaves:lg}}
function treeMats(){if(TREE)return TREE;const tl=new THREE.TextureLoader();const bark=tl.load(ASSETS.bark);bark.encoding=THREE.sRGBEncoding;bark.wrapS=bark.wrapT=THREE.RepeatWrapping;
 const lm=k=>{const t=tl.load(ASSETS[k]);t.encoding=THREE.sRGBEncoding;t.anisotropy=4;return new THREE.MeshStandardMaterial({map:t,alphaTest:.4,side:THREE.DoubleSide,roughness:.8,color:0xe8f0e0})};
 TREE={bark:new THREE.MeshStandardMaterial({map:bark,roughness:.95,color:0xd0c8c0}),leaf:[lm('foliage'),lm('foliage2')],geo:[treeGeo(17),treeGeo(91),treeGeo(53)]};return TREE}
function plantTrees(list){const M=treeMats();for(let v=0;v<3;v++){const sub=list.filter((t,i)=>i%3===v);if(!sub.length)continue;inst(M.geo[v].trunk,M.bark,sub);inst(M.geo[v].leaves,M.leaf[v%2],sub)}}
function buildTrees(){const tr=[];for(const e of edges){if(!(e.a.town&&e.b.town))continue;for(let s=e.a.H+12;s<e.len-e.b.H-8;s+=rnd(9,13))for(const sg of[1,-1]){if(Math.random()<.2)continue;if(e.cross.some(c=>Math.abs(c.s-s)<8))continue;const lat=sg*(e.half+2.4);const k=rnd(.8,1.05);tr.push([e.a.x+e.ux*s-e.uz*lat,0,e.a.z+e.uz*s+e.ux*lat,Math.random()*6,k,k*rnd(.9,1.1),k])}}
 plantTrees(tr)}

setTimeout(()=>{buildTrees();buildCity();linearize(world)},0);

/* ================= signs (country specific) ================= */
const signTex={};
function sTex(key,draw){if(!signTex[key])signTex[key]=canvasTex(256,256,draw);return signTex[key]}
function circ(g,fill,stroke,lw){g.beginPath();g.arc(128,128,118-lw/2,0,7);g.fillStyle=fill;g.fill();if(stroke){g.lineWidth=lw;g.strokeStyle=stroke;g.stroke()}}
function txt(g,s,size,col,y){g.fillStyle=col;g.font=`bold ${size}px Arial, Helvetica, sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(s,128,y||132)}
const SIGN={
speed:n=>sTex('sp'+n,g=>{circ(g,'#fff','#d81e2a',40);txt(g,String(n),n>=100?86:104,'#111')}),
end:()=>sTex('end',g=>{circ(g,'#fff','#555',6);g.strokeStyle='#222';g.lineWidth=5;for(let k=-2;k<=2;k++){g.beginPath();g.moveTo(40+k*14,200+k*14);g.lineTo(200+k*14,40+k*14);g.stroke()}}),
stop:()=>sTex('stop',g=>{g.beginPath();for(let k=0;k<8;k++){const a=Math.PI/8+k*Math.PI/4;g.lineTo(128+120*Math.cos(a),128+120*Math.sin(a))}g.closePath();g.fillStyle='#fff';g.fill();g.beginPath();for(let k=0;k<8;k++){const a=Math.PI/8+k*Math.PI/4;g.lineTo(128+108*Math.cos(a),128+108*Math.sin(a))}g.closePath();g.fillStyle='#c8102e';g.fill();txt(g,'STOP',66,'#fff')}),
yield:()=>sTex('yield',g=>{g.beginPath();g.moveTo(8,30);g.lineTo(248,30);g.lineTo(128,238);g.closePath();g.fillStyle='#d81e2a';g.fill();g.beginPath();g.moveTo(50,54);g.lineTo(206,54);g.lineTo(128,190);g.closePath();g.fillStyle='#fff';g.fill()}),
prio:()=>sTex('prio',g=>{const d=(r,c)=>{g.beginPath();g.moveTo(128,128-r);g.lineTo(128+r,128);g.lineTo(128,128+r);g.lineTo(128-r,128);g.closePath();g.fillStyle=c;g.fill()};d(124,'#222');d(118,'#fff');d(78,'#f5b700')}),
ped:()=>sTex('ped',g=>{g.fillStyle='#1f5fbf';g.fillRect(6,6,244,244);g.beginPath();g.moveTo(128,26);g.lineTo(232,214);g.lineTo(24,214);g.closePath();g.fillStyle='#fff';g.fill();g.fillStyle='#111';for(let k=0;k<4;k++)g.fillRect(60+k*36,186,22,16);g.beginPath();g.arc(136,84,12,0,7);g.fill();g.lineWidth=11;g.strokeStyle='#111';g.lineCap='round';g.beginPath();g.moveTo(132,100);g.lineTo(124,140);g.lineTo(104,172);g.moveTo(124,140);g.lineTo(146,170);g.moveTo(130,108);g.lineTo(108,128);g.moveTo(130,108);g.lineTo(154,124);g.stroke()}),
zone:(n,word,end)=>sTex('z'+n+word+end,g=>{g.fillStyle=end?'#d6d6d6':'#fff';g.fillRect(10,10,236,236);g.lineWidth=6;g.strokeStyle='#111';g.strokeRect(13,13,230,230);g.beginPath();g.arc(128,100,62,0,7);g.fillStyle='#fff';g.fill();g.lineWidth=18;g.strokeStyle=end?'#777':'#d81e2a';g.stroke();txt(g,String(n),64,end?'#555':'#111',104);txt(g,word,44,end?'#555':'#111',204);if(end){g.strokeStyle='#111';g.lineWidth=10;g.beginPath();g.moveTo(30,226);g.lineTo(226,30);g.stroke()}}),
town:(name,ts,end)=>sTex('t'+name+end,g=>{g.fillStyle=ts.bg;g.fillRect(0,64,256,128);g.lineWidth=10;g.strokeStyle=ts.bd;g.strokeRect(8,72,240,112);g.fillStyle=ts.fg;let sz=48;g.font=`bold ${sz}px Arial`;while(g.measureText(name).width>214&&sz>20){sz-=2;g.font=`bold ${sz}px Arial`}txt(g,name,sz,ts.fg,130);if(end){g.strokeStyle='#d81e2a';g.lineWidth=12;g.beginPath();g.moveTo(14,182);g.lineTo(242,74);g.stroke()}}),
curve:dir=>sTex('cv'+dir,g=>{g.beginPath();g.moveTo(128,14);g.lineTo(246,224);g.lineTo(10,224);g.closePath();g.fillStyle='#d81e2a';g.fill();g.beginPath();g.moveTo(128,52);g.lineTo(212,204);g.lineTo(44,204);g.closePath();g.fillStyle='#fff';g.fill();g.save();if(dir==='L'){g.translate(256,0);g.scale(-1,1)}g.strokeStyle='#111';g.lineWidth=16;g.lineCap='butt';g.beginPath();g.moveTo(112,196);g.lineTo(112,140);g.quadraticCurveTo(112,112,140,112);g.lineTo(150,112);g.stroke();g.fillStyle='#111';g.beginPath();g.moveTo(148,92);g.lineTo(176,112);g.lineTo(148,132);g.closePath();g.fill();g.restore()}),
mw:(col,end)=>sTex('mw'+col+end,g=>{g.fillStyle=col;g.fillRect(10,10,236,236);g.lineWidth=6;g.strokeStyle='#fff';g.strokeRect(18,18,220,220);g.fillStyle='#fff';g.fillRect(44,70,168,22);g.beginPath();g.moveTo(60,92);g.lineTo(80,92);g.lineTo(98,220);g.lineTo(40,220);g.fill();g.beginPath();g.moveTo(176,92);g.lineTo(196,92);g.lineTo(216,220);g.lineTo(158,220);g.fill();g.fillRect(124,120,8,30);g.fillRect(124,170,8,40);if(end){g.strokeStyle='#d81e2a';g.lineWidth=16;g.beginPath();g.moveTo(26,230);g.lineTo(230,26);g.stroke()}})
};
let signGroup=new THREE.Group();scene.add(signGroup);
const planeG=new THREE.PlaneGeometry(1,1);
function placeSign(tex,x,z,dx,dz,w,h,y){const ry=Math.atan2(-dx,-dz);const grp=new THREE.Group();grp.position.set(x,0,z);grp.rotation.y=ry;
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,y||2.4,6),MAT.pole);pole.position.y=(y||2.4)/2;grp.add(pole);
 const f=new THREE.Mesh(planeG,new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.1}));f.scale.set(w,h,1);f.position.set(0,(y||2.4)+h/2-.05,.04);grp.add(f);
 const b=new THREE.Mesh(planeG,MAT.signBack);b.scale.set(w*.92,h*.92,1);b.rotation.y=Math.PI;b.position.set(0,(y||2.4)+h/2-.05,.02);grp.add(b);signGroup.add(grp);return grp}
function signAt(e,from,s,lat,tex,w,h,y){const sg=e.a===from?1:-1;const dx=e.ux*sg,dz=e.uz*sg;const al=sg>0?s:e.len-s;const rx=-dz,rz=dx;placeSign(tex,e.a.x+e.ux*al+rx*lat,e.a.z+e.uz*al+rz*lat,dx,dz,w,h,y)}
const lightHeads=[];
function buildSigns(){scene.remove(signGroup);signGroup=new THREE.Group();scene.add(signGroup);lightHeads.length=0;const co=CO[S.cc];
 for(const n of nodes){if(n.kind!=='junction')continue;for(let d=0;d<4;d++){const e=n.arms[d];if(!e)continue;const c=n.ctl[d],from=other(e,n),sAt=e.len-n.H-1.5,lat=e.half+1.6;
  if(c==='stop')signAt(e,from,sAt,lat,SIGN.stop(),.8,.8);else if(c==='yield')signAt(e,from,sAt,lat,SIGN.yield(),.85,.85);else if(c==='prio')signAt(e,from,sAt,lat,SIGN.prio(),.75,.75);
  else if(c==='light'){const sg=e.a===from?1:-1,dx=e.ux*sg,dz=e.uz*sg,al=sg>0?e.len-n.H+.5:n.H-.5,rx=-dz,rz=dx;const x=e.a.x+e.ux*al+rx*(e.half+1.2),z=e.a.z+e.uz*al+rz*(e.half+1.2);
   const grp=new THREE.Group();grp.position.set(x,0,z);grp.rotation.y=Math.atan2(-dx,-dz);const pole=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,3.4,6),MAT.pole);pole.position.y=1.7;grp.add(pole);
   const hs=new THREE.Mesh(new THREE.BoxGeometry(.42,1.2,.3),MAT.dark);hs.position.y=3.9;grp.add(hs);const lm=[];
   for(let k=0;k<3;k++){const mat=new THREE.MeshBasicMaterial({color:0x222222});const disc=new THREE.Mesh(new THREE.CircleGeometry(.14,14),mat);disc.position.set(0,4.3-k*.4,.16);grp.add(disc);lm.push(mat)}
   signGroup.add(grp);lightHeads.push({n,d,lm})}}}
 for(const e of edges){for(const from of[e.a,e.b]){const n=from,arms=n.arms.filter(Boolean),hasZ=z=>arms.some(a=>a!==e&&a.zone===z);const s0=n.H+3,lat=e.half+1.6;
  if(e.zone==='z30'&&arms.some(a=>a!==e&&a.zone!=='z30'))signAt(e,from,s0,lat,SIGN.zone(30,co.zw,0),1,1);
  if(e.zone==='u'&&arms.some(a=>a!==e&&a.zone==='z30'))signAt(e,from,s0,lat,SIGN.zone(30,co.zw,1),1,1);
  if(e.zone==='r'&&n.town)signAt(e,other(e,n),e.len-n.H-30,lat,SIGN.town(co.town,co.ts,0),2,2);
  if(e.zone==='r'&&hasZ('u'))signAt(e,from,s0+4,lat,SIGN.town(co.town,co.ts,1),2,2);
  if(e.zone==='m'&&hasZ('r'))signAt(e,from,s0+6,lat+.5,SIGN.mw(co.mw,0),1.3,1.3);
  if(e.zone==='r'&&hasZ('m'))signAt(e,from,s0+6,lat,SIGN.mw(co.mw,1),1.3,1.3);
  if(e.posted)signAt(e,from,s0+12,lat+(e.zone==='m'?.5:0),SIGN.speed(e.posted),.9,.9);
  else if(arms.some(a=>a!==e&&a.posted&&a.zone===e.zone))signAt(e,from,s0+12,lat+(e.zone==='m'?.5:0),SIGN.end(),.9,.9);
  if(n.curve){const ar=armOf(n,other(e,n)),od=[0,1,2,3].find(d=>d!==ar&&n.arms[d]);signAt(e,other(e,n),e.len-n.H-70,lat,SIGN.curve(turnOf(ar,od)),.95,.95)}
  for(const c of e.cross){const sg=e.a===from?1:-1;const sc=sg>0?c.s:e.len-c.s;signAt(e,from,sc-2,lat,SIGN.ped(),.8,.8)}}}}
function updateLights(){for(const h of lightHeads){const st=lightState(h.n,h.d,simT).st;h.lm[0].color.setHex(st==='R'||st==='RY'?0xff2a2a:0x2a1010);h.lm[1].color.setHex(st==='Y'||st==='RY'?0xffb000:0x2a2210);h.lm[2].color.setHex(st==='G'?0x2bff7a:0x10241a)}}

/* ================= vehicles ================= */
const PAL=[0xd63a3a,0x2f6fd6,0xe0e0e0,0x222428,0x8a8f99,0xf2c12e,0x3aa76d,0x7a2fd6,0xd6702f,0x1d3a6b];
const GEO={};
let ENV=null;
const VM={tyre:new THREE.MeshStandardMaterial({color:0x151515,roughness:.88,metalness:0}),
 chrome:new THREE.MeshStandardMaterial({color:0xe8ecf0,roughness:.14,metalness:1}),
 alloy:new THREE.MeshStandardMaterial({color:0xc9ced6,roughness:.28,metalness:.9}),
 hub:new THREE.MeshStandardMaterial({color:0x1c1e22,roughness:.5,metalness:.4}),
 disc:new THREE.MeshStandardMaterial({color:0x6d7178,roughness:.35,metalness:.8}),
 caliper:new THREE.MeshStandardMaterial({color:0xb3121b,roughness:.4,metalness:.2}),
 trim:new THREE.MeshStandardMaterial({color:0x121316,roughness:.55,metalness:.1}),
 grille:new THREE.MeshStandardMaterial({color:0x0b0c0e,roughness:.35,metalness:.5}),
 suit:new THREE.MeshStandardMaterial({color:0x1c1e23,roughness:.45,metalness:.1}),
 white:new THREE.MeshPhysicalMaterial({color:0xeef0f3,roughness:.32,metalness:.1,clearcoat:.6,clearcoatRoughness:.15}),
 plate:new THREE.MeshStandardMaterial({color:0xf2f2ee,roughness:.4}),
 led:new THREE.MeshBasicMaterial({color:0xffa31a}),
 lens:new THREE.MeshStandardMaterial({color:0xdfe7f0,roughness:.08,metalness:.6,emissive:0xbcd4ff,emissiveIntensity:.6}),
 glass:new THREE.MeshPhysicalMaterial({color:0x05080d,roughness:.04,metalness:.3,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.5})};
for(const k in VM)if(VM[k].isMeshStandardMaterial)VM[k].userData.env=1;
function paint(color){const m=new THREE.MeshPhysicalMaterial({color,metalness:.55,roughness:.32,clearcoat:1,clearcoatRoughness:.06,envMap:ENV,envMapIntensity:1.25});m.userData.env=1;return m}
function cg(key,mk){return GEO[key]||(GEO[key]=mk())}
function mesh(geo,mat,x,y,z,p){const m=new THREE.Mesh(geo,mat);m.position.set(x||0,y||0,z||0);p.add(m);return m}
function bx(w,h,l,mat,x,y,z,p){return mesh(cg('b'+w+'_'+h+'_'+l,()=>new THREE.BoxGeometry(w,h,l)),mat,x,y,z,p)}
function lk(keys,z){const n=keys.length;if(z<=keys[0][0])return keys[0].slice(1);if(z>=keys[n-1][0])return keys[n-1].slice(1);for(let i=0;i<n-1;i++)if(z<=keys[i+1][0]){const t=(z-keys[i][0])/(keys[i+1][0]-keys[i][0]);return keys[i].slice(1).map((v,k)=>v+(keys[i+1][k+1]-v)*t)}}
function loft(keys,opt){opt=opt||{};const segs=opt.segs||36,step=opt.step||.08,za=keys[0][0],zb=keys[keys.length-1][0];let zs=[];for(let z=za;z<zb;z+=step)zs.push(z);zs.push(zb);keys.forEach(k=>zs.push(k[0]));(opt.arches||[]).forEach(([zc,r])=>{for(let k=0;k<=18;k++){const z=zc-r+2*r*k/18;if(z>za&&z<zb)zs.push(z)}});zs=[...new Set(zs.map(z=>+z.toFixed(4)))].sort((a,b)=>a-b);
 const pos=[],idx=[],rings=[];
 for(const z of zs){let [y0,y1,w,wt,n]=lk(keys,z);for(const [zc,r,yc] of(opt.arches||[])){const d=z-zc;if(Math.abs(d)<r)y0=Math.max(y0,yc+Math.sqrt(r*r-d*d))}if(y0>y1-.03)y0=y1-.03;
  const yc=(y0+y1)/2,h=(y1-y0)/2,e=2/n,ring=[];for(let j=0;j<segs;j++){const a=-Math.PI/2+2*Math.PI*j/segs,c=Math.cos(a),s=Math.sin(a);const ex=Math.sign(c)*Math.pow(Math.abs(c),e),ey=Math.sign(s)*Math.pow(Math.abs(s),e);ring.push(pos.length/3);pos.push(w*ex*(1-(1-wt)*Math.max(0,ey)),yc+h*ey,z)}rings.push(ring)}
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<segs;j++){const a=rings[i][j],b=rings[i][(j+1)%segs],c=rings[i+1][j],d=rings[i+1][(j+1)%segs];idx.push(a,b,c,b,d,c)}
 for(const [ri,dir] of[[0,-1],[rings.length-1,1]]){const r=rings[ri],base=pos.length/3;let cy=0;for(const v of r)cy+=pos[v*3+1];pos.push(0,cy/segs,pos[r[0]*3+2]);for(const v of r)pos.push(pos[v*3],pos[v*3+1],pos[v*3+2]);for(let j=0;j<segs;j++){const p=base+1+j,q=base+1+(j+1)%segs;if(dir>0)idx.push(base,p,q);else idx.push(base,q,p)}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g}
function band(keys,zA,zB,y0,ymax,dw,steps,nmin){const o=[];steps=steps||10;for(let i=0;i<=steps;i++){const z=zA+(zB-zA)*i/steps,[b0,b1,w,wt,n]=lk(keys,z),yy=typeof y0==='function'?y0(z):y0;const y1=Math.min(b1+.014,ymax),ys=Math.max(yy,b0+.01);const top=(y1-(b0+b1)/2)/((b1-b0)/2);o.push([z,ys,y1,(w+dw)*(1-(1-wt)*Math.max(0,Math.min(1,top))*.5),1-(1-wt)*.5,Math.max(n,nmin||0)])}return o}
// merged wheel: one geometry, material groups [tyre, alloy, hub, disc, caliper]
function mergeParts(parts){const P=[],N=[],groups=[];let off=0;for(const [geo,mi,mtx] of parts){const g=geo.clone().applyMatrix4(mtx).toNonIndexed();const p=g.attributes.position.array,n=g.attributes.normal.array;for(let i=0;i<p.length;i++){P.push(p[i]);N.push(n[i])}groups.push([off,p.length/3,mi]);off+=p.length/3}
 const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.Float32BufferAttribute(P,3));out.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));groups.sort((a,b)=>a[2]-b[2]);
 // regroup contiguous by material
 const byM={};for(const g of parts.map((p,i)=>i))0;let s=0;const order=[];parts.forEach((p,i)=>order.push(i));out.clearGroups();let cur=0;for(const [st,cnt,mi] of groups.sort((a,b)=>a[0]-b[0]))out.addGroup(st,cnt,mi);return out}
const _M=new THREE.Matrix4(),_Q=new THREE.Quaternion(),_E=new THREE.Euler(),_P=new THREE.Vector3(),_S=new THREE.Vector3();
function mtx(x,y,z,rx,ry,rz,sx,sy,sz){_E.set(rx||0,ry||0,rz||0);_Q.setFromEuler(_E);_P.set(x||0,y||0,z||0);_S.set(sx||1,sy||1,sz||1);return new THREE.Matrix4().compose(_P,_Q,_S)}
function wheelGeo(r,w,spokes,side){return cg('wh'+r+w+spokes+side,()=>{const parts=[];const pts=[[r*.74,-w/2],[r*.9,-w/2],[r*.97,-w/2+w*.12],[r,-w/2+w*.28],[r,w/2-w*.28],[r*.97,w/2-w*.12],[r*.9,w/2],[r*.74,w/2]].map(p=>new THREE.Vector2(p[0],p[1]));
 parts.push([new THREE.LatheGeometry(pts,28),0,mtx(0,0,0,0,0,Math.PI/2)]);
 const o=side*(w/2-.01);parts.push([new THREE.CylinderGeometry(r*.74,r*.74,w*.92,24,1,true),1,mtx(0,0,0,0,0,Math.PI/2)]);
 parts.push([new THREE.CylinderGeometry(r*.72,r*.72,.02,24),2,mtx(-side*w*.25,0,0,0,0,Math.PI/2)]);
 parts.push([new THREE.CylinderGeometry(r*.52,r*.52,.025,24),3,mtx(side*w*.05,0,0,0,0,Math.PI/2)]);
 parts.push([new THREE.BoxGeometry(.07,r*.3,r*.34),4,mtx(side*w*.12,r*.32,-r*.18,.5)]);
 parts.push([new THREE.TorusGeometry(r*.71,r*.035,6,28),1,mtx(o,0,0,0,Math.PI/2)]);
 for(let k=0;k<spokes;k++){const a=k*Math.PI*2/spokes;parts.push([new THREE.BoxGeometry(.035,r*.56,r*.11),1,mtx(o-side*.015,Math.cos(a)*r*.38,Math.sin(a)*r*.38,a,0,0,1,1,1)])}
 parts.push([new THREE.CylinderGeometry(r*.17,r*.17,.05,12),1,mtx(o,0,0,0,0,Math.PI/2)]);
 return mergeParts(parts)})}
const WMATS=[VM.tyre,VM.alloy,VM.hub,VM.disc,VM.caliper];
function wheel(p,x,z,r,w,spokes){const side=Math.sign(x)||1;mesh(wheelGeo(r,w,spokes||10,side),WMATS,x,r,z,p)}
const _v=new THREE.Vector3(),_y=new THREE.Vector3(0,1,0);
function limb(p,mat,a,b,r){const d=_v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const l=d.length();const m=mesh(cg('lb'+r,()=>new THREE.CylinderGeometry(r,r*.85,1,12)),mat,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,p);m.scale.y=l;m.quaternion.setFromUnitVectors(_y,d.normalize());return m}
const shTex=canvasTex(128,256,(g,w,h)=>{g.shadowColor='rgba(0,0,0,.95)';g.shadowBlur=26;g.shadowOffsetX=1000;g.fillStyle='#000';g.fillRect(-1000+30,30,w-60,h-60)});
const shMat=new THREE.MeshBasicMaterial({map:shTex,transparent:true,depthWrite:false,color:0x000000,opacity:.85});
const glowT=canvasTex(64,64,(g)=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64)});
const headGlowM=new THREE.SpriteMaterial({map:glowT,color:0xe8f0ff,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:.9});
function glow(p,mat,x,y,z,s){const sp=new THREE.Sprite(mat);sp.position.set(x,y,z);sp.scale.set(s,s,1);sp.userData.glow=1;sp.visible=S.time==='night';p.add(sp);return sp}
const VK={
car:[[-2.47,.40,.88,.70,.92,3.2],[-2.40,.30,.98,.88,.92,4],[-2.2,.24,1.0,.925,.93,4.5],[-1.2,.22,.99,.935,.93,4.5],[.2,.22,.97,.935,.93,4.5],[1.2,.24,.92,.925,.92,4.2],[1.9,.26,.86,.905,.9,4],[2.28,.30,.76,.86,.88,3.6],[2.44,.36,.64,.76,.85,3.2],[2.5,.42,.56,.55,.8,2.8]],
carG:[[-2.30,.95,.99,.80,.8,3],[-2.24,.95,1.15,.82,.78,3],[-2.05,.95,1.34,.82,.76,3],[-1.6,.95,1.43,.82,.76,3],[-.6,.95,1.47,.83,.76,3],[.15,.95,1.45,.83,.76,3],[.5,.9,1.33,.84,.78,3],[.85,.88,1.13,.85,.8,3],[1.12,.87,.93,.85,.85,3]],
van:[[-2.56,.38,1.9,.92,.92,5],[-2.46,.3,2.06,.99,.93,6],[1.15,.3,2.09,.99,.93,6],[1.7,.32,1.84,.99,.92,5],[2.25,.34,1.26,.97,.9,4.5],[2.5,.4,.96,.9,.88,4],[2.6,.48,.76,.7,.85,3.5]],
cab:[[2.6,.55,3.66,1.24,.97,8],[3.0,.55,3.70,1.25,.97,8],[4.3,.55,3.70,1.25,.96,7],[4.75,.55,3.55,1.25,.95,6],[4.92,.58,3.25,1.24,.94,5],[5.0,.62,2.6,1.2,.95,4.5],[5.06,.75,1.7,1.1,.95,4]],
box:[[-5.04,1.1,3.9,1.21,1,10],[-4.98,1.05,3.95,1.25,1,10],[2.4,1.05,3.95,1.25,1,10],[2.46,1.1,3.9,1.21,1,10]],
bus:[[-6.0,.45,2.85,1.15,.97,5],[-5.92,.33,3.0,1.27,.97,6],[5.6,.33,3.0,1.275,.97,6],[5.9,.35,2.95,1.27,.96,5.5],[6.06,.45,2.75,1.2,.95,4.5]],
pod:[[-2.1,2.9,3.22,.75,.9,5],[-1.9,2.9,3.32,.85,.9,5],[1.3,2.9,3.32,.85,.9,5],[1.6,2.9,3.2,.7,.9,5]],
moto:[[-.92,.99,1.06,.03,.9,3],[-.75,.93,1.07,.09,.9,3],[-.45,.85,1.01,.15,.9,3],[-.15,.79,.96,.19,.9,3],[.05,.70,1.03,.25,.85,3],[.3,.56,1.09,.3,.8,3],[.5,.43,1.03,.36,.85,3],[.7,.45,1.0,.34,.85,3],[.88,.54,.93,.22,.85,3],[1.0,.62,.79,.07,.85,3]]};
function vehMesh(type,color){const g=new THREE.Group(),body=paint(color);
 const tail=new THREE.MeshBasicMaterial({color:0x5a0000}),iL=new THREE.MeshBasicMaterial({color:0x3a2600}),iR=new THREE.MeshBasicMaterial({color:0x3a2600});
 const tailGlow=new THREE.SpriteMaterial({map:glowT,color:0xff2020,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:.45});let L=4.9,W=1.86;
 const ind=(s,x,y,z,sz)=>bx(sz||.09,.06,.05,s>0?iL:iR,s*x,y,z,g);
 if(type==='car'){
  mesh(cg('carB',()=>loft(VK.car,{arches:[[-1.45,.43,.36],[1.45,.43,.36]],segs:44,step:.06})),body,0,0,0,g);
  mesh(cg('carG',()=>loft(VK.carG,{step:.06,segs:40})),VM.glass,0,0,0,g);
  mesh(cg('carSk',()=>loft(band(VK.car,-2.46,2.49,.2,.33,.008,40,0),{segs:44,step:.06})),VM.trim,0,0,0,g);
  mesh(cg('carChr',()=>loft(band(VK.carG,-2.2,1.02,.95,.975,.012,24,0),{segs:40})),VM.chrome,0,0,0,g);
  mesh(cg('carTl',()=>loft(band(VK.car,-2.475,-2.26,.85,.94,.006,6,0),{segs:44,step:.03})),tail,0,0,0,g);
  mesh(cg('carHl',()=>loft(band(VK.car,2.2,2.49,.655,.705,.006,8,0),{segs:44,step:.03})),VM.lens,0,0,0,g);
  mesh(cg('carGr',()=>loft(band(VK.car,2.38,2.51,.43,.57,.006,4,0),{segs:44,step:.03})),VM.grille,0,0,0,g);
  for(const z of[-1.45,1.45])bx(1.7,.5,.86,VM.trim,0,.58,z,g);
  for(const s of[1,-1]){for(const z of[.95,-.12,-1.2])bx(.006,.6,.012,VM.trim,s*.938,.62,z,g);
   const m=mesh(cg('mir',()=>{const q=new THREE.SphereGeometry(.12,14,10);q.scale(.5,.55,1);return q}),body,s*.97,1.02,.74,g);
   bx(.04,.03,1.75,VM.chrome,s*.6,1.49,-.9,g);const ex=mesh(cg('exh',()=>new THREE.CylinderGeometry(.045,.05,.16,14)),VM.chrome,s*.45,.31,-2.42,g);ex.rotation.x=Math.PI/2;
   ind(s,.8,.69,2.26,.12);ind(s,.83,.9,-2.38);glow(g,headGlowM,s*.62,.68,2.5,.9);glow(g,tailGlow,s*.72,.9,-2.5,.7)}
  bx(.52,.11,.012,VM.plate,0,.56,-2.475,g);bx(.52,.11,.012,VM.plate,0,.44,2.51,g);bx(.05,.06,.18,VM.trim,0,1.5,-1.75,g);
  [[.8,1.45],[-.8,1.45],[.8,-1.45],[-.8,-1.45]].forEach(p=>wheel(g,p[0],p[1],.345,.245,10))}
 else if(type==='van'){L=5.2;W=2;
  mesh(cg('vanB',()=>loft(VK.van,{arches:[[-1.6,.45,.37],[1.6,.45,.37]]})),body,0,0,0,g);
  mesh(cg('vanG',()=>loft(band(VK.van,.7,2.28,1.15,9,.02,12))),VM.glass,0,0,0,g);
  mesh(cg('vanSk',()=>loft(band(VK.van,-2.55,2.58,.2,.4,.008,30,0))),VM.trim,0,0,0,g);
  mesh(cg('vanHl',()=>loft(band(VK.van,2.3,2.58,.8,.92,.006,6,0),{step:.03})),VM.lens,0,0,0,g);
  for(const z of[-1.6,1.6])bx(1.8,.5,.9,VM.trim,0,.6,z,g);
  for(const s of[1,-1]){ind(s,.88,.84,2.38);bx(.1,.5,.05,tail,s*.9,1.2,-2.58,g);glow(g,headGlowM,s*.66,.86,2.62,.9);glow(g,tailGlow,s*.9,1.2,-2.62,.7)}
  [[.88,1.6],[-.88,1.6],[.88,-1.6],[-.88,-1.6]].forEach(p=>wheel(g,p[0],p[1],.37,.26,6))}
 else if(type==='moto'){L=2.1;W=.8;
  mesh(cg('motoB',()=>loft(VK.moto,{step:.04,segs:28})),body,0,0,0,g);
  mesh(cg('motoE',()=>loft([[-.15,.32,.78,.15,.95,4],[.35,.30,.74,.16,.95,4]],{segs:16})),VM.hub,0,0,0,g);
  mesh(cg('motoS',()=>loft([[-.62,.98,1.05,.11,.9,3],[-.12,.94,1.0,.16,.9,3]],{segs:16,step:.04})),VM.trim,0,0,0,g);
  mesh(cg('motoW',()=>loft([[.5,1.0,1.17,.13,.6,3],[.62,.98,1.14,.16,.7,3],[.8,.92,1.0,.17,.8,3]],{segs:16,step:.03})),VM.glass,0,0,0,g);
  wheel(g,.06,.72,.3,.12,5);wheel(g,.09,-.72,.31,.18,5);
  for(const s of[1,-1]){limb(g,VM.chrome,[s*.09,.3,.72],[s*.08,1.0,.55],.03);const d=mesh(cg('mdisc',()=>new THREE.CylinderGeometry(.16,.16,.01,20)),VM.disc,s*.1,.3,.72,g);d.rotation.z=Math.PI/2}
  limb(g,VM.alloy,[0,.31,-.72],[0,.46,-.05],.045);limb(g,VM.chrome,[-.13,.36,-.05],[-.15,.52,-.6],.055);
  bx(.2,.045,.06,VM.lens,0,.74,.97,g);bx(.12,.035,.03,tail,0,1.02,-.88,g);glow(g,headGlowM,0,.74,1.02,.7);glow(g,tailGlow,0,1.02,-.92,.5);for(const s of[1,-1]){ind(s,.12,.72,.9);ind(s,.09,.98,-.83)}
  const r=new THREE.Group();g.add(r);limb(r,VM.suit,[0,1.08,-.25],[0,1.42,.14],.2);const hm=mesh(cg('helm',()=>new THREE.SphereGeometry(.16,18,14)),body,0,1.5,.27,r);hm.scale.set(1,.95,1.12);const vz=mesh(cg('visor',()=>new THREE.SphereGeometry(.12,14,8,0,Math.PI*2,0,Math.PI/2)),VM.glass,0,1.5,.36,r);vz.rotation.x=Math.PI/2.2;
  for(const s of[1,-1]){limb(r,VM.suit,[s*.17,1.36,.1],[s*.21,1.04,.5],.065);limb(r,VM.suit,[s*.14,1.06,-.22],[s*.22,.86,.12],.095);limb(r,VM.suit,[s*.22,.86,.12],[s*.17,.55,-.2],.07)}}
 else if(type==='truck'){L=10;W=2.5;
  mesh(cg('cab',()=>loft(VK.cab,{arches:[[3.9,.62,.5]],step:.06,segs:40})),body,0,0,0,g);
  mesh(cg('cabWS',()=>loft(band(VK.cab,4.55,5.0,2.25,3.45,.02,10),{segs:40})),VM.glass,0,0,0,g);
  mesh(cg('cabSW',()=>loft(band(VK.cab,3.65,4.5,2.35,3.15,.02,6,14),{segs:40})),VM.glass,0,0,0,g);
  mesh(cg('cabVis',()=>loft(band(VK.cab,4.6,4.96,3.3,3.48,.035,6,0),{segs:40})),VM.trim,0,0,0,g);
  mesh(cg('bump',()=>loft([[4.7,.5,1.02,1.25,.97,6],[5.05,.52,1.0,1.24,.97,5],[5.14,.6,.92,1.15,.95,4]],{segs:32})),VM.trim,0,0,0,g);
  for(let k=0;k<5;k++)bx(1.5-k*.06,.05,.04,VM.chrome,0,1.22+k*.15,5.03-k*.01,g);
  for(const s of[1,-1]){const h=bx(.55,.07,.14,VM.lens,s*.86,1.12,5.0,g);h.rotation.y=-s*.18;ind(s,1.18,1.12,4.95);glow(g,headGlowM,s*.86,1.12,5.12,1.1);
   limb(g,VM.trim,[s*1.25,2.9,4.6],[s*1.5,2.7,4.75],.03);bx(.08,.45,.18,VM.trim,s*1.52,2.55,4.75,g);bx(.4,.06,.5,VM.alloy,s*1.05,.62,4.5,g)}
  bx(1.0,.36,9.3,VM.trim,0,.78,-.2,g);const ft=mesh(cg('ftank',()=>new THREE.CylinderGeometry(.3,.3,1.2,20)),VM.chrome,.95,.72,1.6,g);ft.rotation.x=Math.PI/2;bx(1.9,.5,1.0,VM.trim,0,.9,3.9,g);
  mesh(cg('box',()=>loft(VK.box,{segs:48,step:.5})),VM.white,0,0,0,g);
  for(let z=-4.6;z<2.4;z+=.7)for(const s of[1,-1])bx(.02,2.8,.05,VM.alloy,s*1.258,2.5,z,g);
  for(const s of[1,-1]){bx(.05,.42,3.4,VM.trim,s*1.2,.82,-.6,g);bx(.3,.12,.04,tail,s*.9,1.25,-5.06,g);ind(s,1.13,1.25,-5.06);glow(g,tailGlow,s*.9,1.25,-5.12,.8);bx(.4,.5,.02,VM.trim,s*.98,.55,-4.6,g)}
  wheel(g,1.08,3.9,.52,.38,8);wheel(g,-1.08,3.9,.52,.38,8);for(const z of[-2.6,-3.9])for(const s of[1,-1])wheel(g,s*.98,z,.52,.6,8)}
 else if(type==='bus'){L=12;W=2.55;
  mesh(cg('bus',()=>loft(VK.bus,{arches:[[-2.5,.62,.5],[3.5,.62,.5]],step:.2,segs:40})),body,0,0,0,g);
  mesh(cg('busG',()=>loft(band(VK.bus,-5.94,6.08,z=>z>5.6?1.25-(z-5.6)*.55:1.25,2.75,.02,24,14),{segs:40,step:.2})),VM.glass,0,0,0,g);
  mesh(cg('busSk',()=>loft(band(VK.bus,-5.98,6.04,.25,.55,.01,24,0),{segs:40,step:.2})),VM.trim,0,0,0,g);
  mesh(cg('pod',()=>loft(VK.pod,{segs:28})),VM.white,0,0,0,g);
  for(const z of[-2.5,3.5])bx(2.2,.6,1.2,VM.trim,0,.75,z,g);
  for(const z of[4.6,.55,-3.6]){bx(.03,2.05,1.25,VM.glass,-1.3,1.38,z,g);bx(.035,2.1,.04,VM.alloy,-1.3,1.38,z,g)}
  bx(1.5,.2,.03,VM.led,0,2.6,6.09,g);
  for(const s of[1,-1]){const h=bx(.55,.07,.12,VM.lens,s*.82,.78,6.04,g);h.rotation.y=-s*.25;ind(s,1.08,.78,5.98);bx(.1,.55,.05,tail,s*1.08,1.05,-6.02,g);glow(g,headGlowM,s*.82,.78,6.14,1);glow(g,tailGlow,s*1.08,1.05,-6.08,.8);
   limb(g,VM.trim,[s*1.2,2.75,5.7],[s*1.45,2.6,6.1],.03);bx(.06,.4,.15,VM.trim,s*1.47,2.35,6.12,g)}
  wheel(g,1.08,3.5,.5,.32,8);wheel(g,-1.08,3.5,.5,.32,8);wheel(g,1.0,-2.5,.5,.55,8);wheel(g,-1.0,-2.5,.5,.55,8)}
 const sh=mesh(cg('sh'+L+W,()=>{const q=new THREE.PlaneGeometry(W+.55,L+.7);q.rotateX(-Math.PI/2);return q}),shMat,0,.03,0,g);sh.renderOrder=-1;
 linearize(g);return{g,tail,iL,iR,L,W,tailGlow}}
const AI=[],aiGroup=new THREE.Group();scene.add(aiGroup);
const clsOf={car:'B',van:'B',moto:'A',truck:'C',bus:'D'};
function spawnAI(){for(const a of AI)aiGroup.remove(a.mesh.g);AI.length=0;
 const plan=[];for(let k=0;k<18;k++)plan.push(['town',k<12?'car':k<14?'van':k<15?'bus':k<16?'truck':'moto']);for(let k=0;k<6;k++)plan.push(['r',k<4?'car':k<5?'truck':'van']);for(let k=0;k<10;k++)plan.push(['m',k<7?'car':k<9?'truck':'van']);
 for(const [zone,type] of plan){const pool=edges.filter(e=>zone==='town'?(e.zone==='u'||e.zone==='z30'):e.zone===zone);
  for(let tries=0;tries<30;tries++){const e=pick(pool),dir=Math.random()<.5?1:-1,lane=e.lanes>1?(Math.random()<.35?1:0):0;const s=rnd(e.a.H+8,e.len-e.b.H-8);
   const from=dir>0?e.a:e.b,to=dir>0?e.b:e.a;if(AI.some(o=>o.e===e&&o.from===from&&Math.abs(o.s-s)<18))continue;if(P.ok&&(P.e===e||P.startE===e))continue;
   const m=vehMesh(type,pick(PAL));aiGroup.add(m.g);const cls=clsOf[type];
   const a={type,cls,mesh:m,len:m.L,wid:m.W,e,from,to,s,lane,lat:laneLat(e,lane),v:0,mode:'edge',next:null,vf:rnd(.86,1.02),fast:lane===1,blinkT:0,patience:rnd(3,6),waitT:0,stopped:false,x:0,z:0,fx:0,fz:1,inNode:null,inArm:-1,outArm:-1,headNode:to,distLine:99,blink:null};
   a.v=Math.min(10,(limitFor(e,cls)||100)/3.6*.7);AI.push(a);break}}}
function aiPos(a){if(a.mode==='edge'){const dx=(a.to.x-a.from.x)/a.e.len,dz=(a.to.z-a.from.z)/a.e.len;a.fx=dx;a.fz=dz;a.x=a.from.x+dx*a.s-dz*a.lat;a.z=a.from.z+dz*a.s+dx*a.lat}else{const p=bezAt(a.B,a.u);a.x=p.x;a.z=p.z;a.fx=p.fx;a.fz=p.fz}}
function chooseNext(a){const n=a.to,inA=armOf(n,a.from);const opts=[];for(let d=0;d<4;d++)if(n.arms[d]&&d!==inA)opts.push(d);let d=opts.length?pick(opts):inA;
 if(n.kind==='junction'&&opts.includes((inA+2)%4)&&Math.random()<.45)d=(inA+2)%4;a.inArm=inA;a.outArm=d;a.next=n.arms[d]}
function idm(v,v0,gap,dv,acc,s0){const b=3,T=1.2;const ss=s0+Math.max(0,v*T+v*dv/(2*Math.sqrt(acc*b)));let r=acc*(1-Math.pow(Math.max(v,0)/Math.max(v0,.1),4));if(gap<1e8)r-=acc*(ss/Math.max(gap,.1))**2;return clamp(r,-9,acc)}
const vehicles=()=>P.ok?[...AI,P]:AI;
function leaderGap(a,range,same){let gap=1e9,lv=0;for(const o of vehicles()){if(o===a)continue;if(same&&o.fx*a.fx+o.fz*a.fz<.7)continue;const rx=o.x-a.x,rz=o.z-a.z,al=rx*a.fx+rz*a.fz;if(al<=0||al>range)continue;const la=Math.abs(-rx*a.fz+rz*a.fx);if(la>(a.wid+o.wid)/2+.4)continue;const g=al-(a.len+o.len)/2;if(g<gap){gap=g;lv=(o.v||0)*(o.fx*a.fx+o.fz*a.fz)}}return{gap,lv}}
function blockedAt(a,n){for(const o of vehicles()){if(o===a)continue;
  if(o.inNode===n){if(o.inArm!==a.inArm&&conflict(n,a.inArm,a.outArm,o.inArm,o.outArm>=0?o.outArm:(o.inArm+2)%4))return true;continue}
  if(o.headNode===n&&o.inArm>=0&&o.distLine<38){if(mustYield(n,a.inArm,a.outArm,o.inArm,o.outArm)){const eta=o.distLine/Math.max(o.v,.6);if(eta<4.5)return true}}}
 return false}
function exitBlocked(a){const n=a.to;if(!a.next||a.outArm<0)return false;const b=bnd(n,a.outArm,true,0);const X=b.x+b.d[0]*(a.len/2+1.5),Z=b.z+b.d[1]*(a.len/2+1.5);for(const o of vehicles()){if(o===a||o.inNode===n)continue;if(Math.hypot(o.x-X,o.z-Z)<(o.len+a.len)/2+1&&o.v<2&&o.fx*b.d[0]+o.fz*b.d[1]>.5)return true}return false}
function lineStop(a,dist,dt){const n=a.to;if(n.kind!=='junction')return false;const c=n.ctl[a.inArm];if(dist<12&&exitBlocked(a))return true;
 if(c==='light'){const L=lightState(n,a.inArm,simT);if(L.st==='R'||L.st==='RY')return true;if(L.st==='Y'&&dist>a.v*1.4+1)return true}
 if(c==='stop'&&!a.stopped){if(dist<2&&a.v<.3)a.stopped=true;else return true}
 if(dist<24){if(blockedAt(a,n)){if(a.v<.3)a.waitT+=dt;if(a.waitT>a.patience&&!vehicles().some(o=>o!==a&&o.inNode===n))return false;return true}a.waitT=0}
 return false}
function updAI(a,dt){const e=a.e;
 if(a.mode==='edge'){if(!a.next)chooseNext(a);const lim=(limitFor(e,a.cls)||(a.fast?150:125))/3.6*a.vf*(a.fast&&e.zone==='m'?1.12:1);
  const front=a.s+a.len/2,endS=e.len-a.to.H;a.distLine=endS-.4-front;a.headNode=a.to;a.inNode=null;
  let {gap,lv}=leaderGap(a,70);let s0=2.2;
  const nT=a.to.kind==='junction'?turnOf(a.inArm,a.outArm):'S';let v0=lim;
  if(a.distLine<45&&a.to.kind==='junction'&&nT!=='S'){v0=Math.min(v0,Math.max(nT==='R'?5:7,Math.sqrt(2*2.2*Math.max(a.distLine,0)+(nT==='R'?25:49))))}
  if(a.to.kind==='bend'&&a.distLine<70){const perp=a.next&&Math.abs(a.next.ux*e.ux+a.next.uz*e.uz)<.5;if(perp)v0=Math.min(v0,Math.sqrt(2*2.5*Math.max(a.distLine,0)+(a.to.town?49:225)))}
  if(a.distLine<55&&lineStop(a,a.distLine,dt)){if(a.distLine<gap){gap=a.distLine;lv=0;s0=.3}}
  for(const c of e.cross){const cs=a.from===e.a?c.s:e.len-c.s,d=cs-3.2-front;if(d>-1.5&&d<40&&cBlocked(c)){if(d<gap){gap=Math.max(d,0);lv=0;s0=.3}}}
  // motorway lane logic
  if(e.zone==='m'){const remain=e.len-a.s;const want=a.fast&&!(a.to===M1||a.to===M2)||a.fast&&remain>160?1:0;if(want!==a.lane){a.lane=want;a.blink=want?'L':'R';a.blinkT=3}}
  const tl=laneLat(e,a.lane);a.lat+=clamp(tl-a.lat,-1.6*dt,1.6*dt);if(Math.abs(tl-a.lat)<.05&&!(a.blinkT>0))a.blink=null;
  const acc=idm(a.v,v0,gap,a.v-lv,a.cls==='C'||a.cls==='D'?1.2:2.2,s0);a.v=Math.max(0,a.v+acc*dt);a.braking=acc<-1;a.s+=a.v*dt;
  if(a.distLine<40&&a.to.kind==='junction'){const tt=turnOf(a.inArm,a.outArm);a.blink=tt==='L'?'L':tt==='R'?'R':a.blink}
  if(a.s>=e.len-a.to.H){const n=a.to;a.B=bez(n,a.inArm<0?armOf(n,a.from):a.inArm,a.outArm,Math.round((a.lat-e.median/2)/LW-.5),0);a.mode='node';a.u=0;a.inNode=n;a.headNode=null;a.stopped=false;a.waitT=0}
 }else{const n=a.to;a.nw=a.v<.2?(a.nw||0)+dt:0;const {gap,lv}=leaderGap(a,30,a.nw>1.5);const tt=turnOf(a.inArm,a.outArm);const v0=n.kind==='bend'?(n.town?7:n.perp?15:(limitFor(e,a.cls)||125)/3.6):tt==='R'?5.5:tt==='L'?7.5:(limitFor(e,a.cls)||110)/3.6;
  const acc=idm(a.v,v0,gap,a.v-lv,2,1.5);a.v=Math.max(0,a.v+acc*dt);a.braking=acc<-1;a.u+=a.v*dt/a.B.len;
  if(a.u>=1){const ne=a.next;a.from=n;a.to=other(ne,n);a.e=ne;a.s=n.H;a.lane=0;a.lat=laneLat(ne,0);a.mode='edge';a.next=null;a.inNode=null;a.inArm=-1;a.outArm=-1;a.blink=null;a.blinkT=0;
   if(ne.zone==='m'){a.fast=Math.random()<.35}chooseNext(a)}}
 if(a.blinkT>0)a.blinkT-=dt;
 aiPos(a);const g=a.mesh.g;g.position.set(a.x,0,a.z);g.rotation.y=Math.atan2(a.fx,a.fz);
 a.mesh.tail.color.setHex(a.braking||a.v<.2?0xff1a1a:0x6a0000);a.mesh.tailGlow.opacity=a.braking||a.v<.2?1:.4;const on=Math.floor(simT*2.5)%2===0;a.mesh.iL.color.setHex(a.blink==='L'&&on?0xffa000:0x3a2600);a.mesh.iR.color.setHex(a.blink==='R'&&on?0xffa000:0x3a2600)}

/* pedestrians */
const pedPool=[];const pedG=new THREE.Group();scene.add(pedG);
for(let k=0;k<20;k++){const g=new THREE.Group();const c=new THREE.MeshLambertMaterial({color:pick([0x3355aa,0xaa3344,0x338855,0xccaa33,0x885599,0xdddddd])});box(.5,.9,.3,c,0,1.1,0,g);box(.4,.65,.25,MAT.dark,0,.33,0,g);const h=new THREE.Mesh(new THREE.SphereGeometry(.16,8,6),new THREE.MeshLambertMaterial({color:0xe0b090}));h.position.y=1.75;g.add(h);g.visible=false;pedG.add(g);pedPool.push({g,busy:false})}
function onCrossing(c,margin){for(const o of vehicles()){const px=o.x-c.e.a.x,pz=o.z-c.e.a.z,al=px*c.e.ux+pz*c.e.uz,pp=Math.abs(-px*c.e.uz+pz*c.e.ux);if(pp<c.e.half+1&&Math.abs(al-c.s)<o.len/2+(margin||1.5))return true}return false}
function cBlocked(c){return c.peds.some(p=>p.st==='cross'||(p.st==='wait'&&p.t>.6))}
function updPeds(dt){for(const c of crossings){c.next-=dt;if(c.next<0&&c.peds.length<2){c.next=rnd(6,16);const pl=pedPool.find(p=>!p.busy);if(pl&&!onCrossing(c,40)){pl.busy=true;pl.g.visible=true;const side=Math.random()<.5?1:-1;c.peds.push({pl,lat:side*c.L,dir:-side,st:'wait',t:0})}}
  for(const p of c.peds){p.t+=dt;if(p.st==='wait'&&p.t>1.3&&!onCrossing(c,2.5))p.st='cross';if(p.st==='cross')p.lat+=p.dir*1.35*dt;
   p.pl.g.position.set(c.x+c.rx*p.lat,p.st==='cross'?Math.abs(Math.sin(p.t*7))*.05:0,c.z+c.rz*p.lat);p.pl.g.rotation.y=Math.atan2(c.rx*p.dir,c.rz*p.dir);p.x=c.x+c.rx*p.lat;p.z=c.z+c.rz*p.lat;
   if(p.st==='cross'&&p.lat*p.dir>=c.L){p.st='done';p.pl.busy=false;p.pl.g.visible=false}}
  c.peds=c.peds.filter(p=>p.st!=='done')}}

/* ================= player ================= */
const P={ok:false,x:0,z:0,h:0,v:0,steer:0,fx:0,fz:1,len:4.3,wid:1.8,inNode:null,inArm:-1,outArm:-1,headNode:null,distLine:99};
let simT=0,state='menu',paused=false,camMode=0,model=null,log=[],route=null,cool={},tmr={},muted=false,examEnd=false;
const keys={};const touch={};
function resetPlayer(){const sp=SPEC[S.cls];if(P.mesh)scene.remove(P.mesh.g);P.mesh=vehMesh(sp.mesh,S.cls==='C'?0x2f6fd6:S.cls==='D'?0xf2c12e:0xff6a1a);scene.add(P.mesh.g);
 Object.assign(P,{ok:true,lim:50,zone:'u',sp,len:sp.len,wid:sp.wid,v:0,steer:0,belt:S.cls==='A',ind:null,indT:0,e:null,dirS:1,inNode:null,inArm:-1,outArm:-1,headNode:null,fromNode:null,prevAl:null,lane:0,onLeft:0,keepT:0,slowT:0,tailT:0,harshT:0,app:null,entry:null,overT:new Map(),stopT:0,beltDone:false});
 const from=P.start?P.start[0]:G[3][4],to=P.start?P.start[1]:G[3][3];const e=edgeBetween(from,to);P.startE=e;const dx=(to.x-from.x)/e.len,dz=(to.z-from.z)/e.len,s=30;P.x=from.x+dx*s-dz*1.75;P.z=from.z+dz*s+dx*1.75;P.h=Math.atan2(dx,dz);P.fx=dx;P.fz=dz}

/* scoring models */
function makeModel(){const cc=S.cc;
 if(cc==='de')return{minor:0,cnt:{},failed:false,add(c,s){if(s==='S'){this.failed=true;this.reason='S:'+c}else if(s!=='i'){this.minor+=s==='M'?2:1;this.cnt[c]=(this.cnt[c]||0)+1;if(this.minor>=6||this.cnt[c]>=3){this.failed=true;this.reason='accum'}}},pass(){return!this.failed},
  hud(){return`${t('deMinor')}<div class="big">${this.minor}<small style="font-size:16px;color:var(--mut)"> / 6</small></div><div class="bar"><i style="width:${Math.min(100,this.minor/6*100)}%;background:${this.minor>=4?'var(--red)':'var(--amb)'}"></i></div>`}};
 if(cc==='fr'){const pts={};CATS.forEach(([k,m])=>pts[k]=m);return{pts,elim:false,failed:false,lastBonus:-99,add(c,s){if(s==='S'){this.elim=true;this.failed=true;this.reason='S:'+c;return}const k=FRCAT[c];if(s==='i'){if(simT-this.lastBonus<8)return;this.lastBonus=simT}this.pts[k]=Math.max(0,this.pts[k]-(s==='M'?2:1));if(this.total()<20){this.failed=true;this.reason='low'}},total(){return Object.values(this.pts).reduce((a,b)=>a+b,0)},pass(){return!this.elim&&this.total()>=20},
  hud(){const tt=this.total();return`${t('frScore')}<div class="big">${tt}<small style="font-size:16px;color:var(--mut)"> / 31</small></div><div class="bar"><i style="width:${tt/31*100}%;background:${tt<23?'var(--red)':'var(--grn)'}"></i></div>`}}}
 return{pts:0,maj:0,failed:false,add(c,s){if(s==='i')return;if(s==='m')this.pts+=1;else if(s==='M'){this.pts+=3;this.maj+=3}else this.pts+=10;if(this.pts>=10){this.failed=true;this.reason=s==='S'?'S:'+c:'pts'}else if(this.maj>6){this.failed=true;this.reason='pts'}},pass(){return!this.failed},
  hud(){return`${t('bgPts')}<div class="big">${this.pts}<small style="font-size:16px;color:var(--mut)"> / 10</small></div><div class="bar"><i style="width:${Math.min(100,this.pts*10)}%;background:${this.pts>=6?'var(--red)':'var(--amb)'}"></i></div><div style="margin-top:4px">${this.maj}/6 ${t('bgMajor')}</div>`}}}
const sevName=s=>s==='m'?t('minor'):s==='M'?t('major'):s==='S'?t('serious'):t('info');
function fault(code,cd){const sev=SEV[code][CO[S.cc].i];if(!sev)return;if(cool[code]&&simT-cool[code]<(cd||8))return;cool[code]=simT;
 const [ti,ex]=ft(code);log.push({code,sev,t:simT,x:Math.round(P.x),z:Math.round(P.z),n:P.entry&&P.entry.n.id,ind:P.entry&&P.entry.ind});const wasFailed=model.failed;model.add(code,sev);
 const d=document.createElement('div');d.className='toast '+sev;d.innerHTML=`<em>${sevName(sev)}</em><b>${ti}</b>${ex}`;$('#toasts').prepend(d);setTimeout(()=>d.remove(),5200);while($('#toasts').children.length>4)$('#toasts').lastChild.remove();
 beep(sev==='S'?220:sev==='M'?330:520,sev==='S'?.5:.18);renderScore();
 if(model.failed&&!wasFailed){if(S.mode==='exam'){examEnd=true;setTimeout(()=>endExam(false),1400);flash(t('stopped'))}else{const d2=document.createElement('div');d2.className='toast S';d2.innerHTML=`<b>${t('wouldFail')}</b>`;$('#toasts').prepend(d2);setTimeout(()=>d2.remove(),5000);model=makeModel()}}}
function flash(s,ms){const m=$('#msg');m.textContent=s;m.style.opacity=1;clearTimeout(flash.t);flash.t=setTimeout(()=>m.style.opacity=0,ms||2200)}

/* route */
function shortest(src,prev,dst){const dist=new Map([[src,0]]),par=new Map(),Q=[src],done=new Set();while(Q.length){Q.sort((a,b)=>dist.get(a)-dist.get(b));const u=Q.shift();if(done.has(u))continue;done.add(u);if(u===dst)break;
  for(const e of u.arms){if(!e)continue;const w=other(e,u);if(u===src&&w===prev&&src!==dst)continue;const nd=dist.get(u)+e.len;if(nd<(dist.get(w)??1e9)){dist.set(w,nd);par.set(w,u);Q.push(w)}}}
 if(!dist.has(dst))return null;const p=[dst];let c=dst;while(c!==src){c=par.get(c);p.unshift(c)}return p}
function buildPath(from,prev){route.path=[];let cur=from,pv=prev;for(let k=route.ki;k<route.keys.length;k++){const seg=shortest(cur,pv,route.keys[k]);if(!seg)break;route.path.push(...(route.path.length?seg.slice(1):seg));if(seg.length>1)pv=seg[seg.length-2];cur=route.keys[k]}}
function pickStart(){const pool=edges.filter(e=>e.a.town&&e.b.town&&!LIGHTS.has(e.a.id)&&!LIGHTS.has(e.b.id));const e=pick(pool);P.start=Math.random()<.5?[e.a,e.b]:[e.b,e.a]}
const ROUTES={
 town:()=>{const tw=G.flat().filter(n=>n.kind==='junction');const sh=tw.sort(()=>Math.random()-.5);const must=[pick([...LIGHTS].map(id=>nodes[id])),pick([...STOPS].map(id=>nodes[id]))];return [...sh.slice(0,3),...must,...sh.slice(3,5)].sort(()=>Math.random()-.5)},
 country:()=>Math.random()<.5?[G[0][2],W1,W2,N1,G[2][0],pick(G.flat())]:[G[2][0],N1,W2,W1,G[0][2],pick(G.flat())],
 mw:()=>Math.random()<.5?[G[2][0],N1,M1,M2,S1,G[2][4],pick(G.flat())]:[G[2][4],S1,M2,M1,N1,G[2][0],pick(G.flat())],
 full:()=>{const a=Math.random()<.5;return [pick(G.flat()),...(a?[G[0][2],W1,W2,N1,M1,M2,S1,G[2][4]]:[G[2][4],S1,M2,M1,N1,W2,W1,G[0][2]]),pick(G.flat()),pick(G.flat())]}};
function newRoute(fromNode,prevNode){const kind=S.route==='mix'?pick(['town','country','mw','full']):S.route;let keys=ROUTES[kind]().filter(n=>n);keys=keys.filter((n,k)=>n!==(k?keys[k-1]:fromNode));
 route={kind,keys,ki:0,path:[],pull:false};buildPath(fromNode,prevNode);if(state!=='menu')flash(t('route')+': '+t({town:'rTown',country:'rCountry',mw:'rMw',full:'rFull'}[kind]))}
function nextInstr(){if(!route)return null;if(route.pull)return{type:'dest',d:0};const p=route.path;if(!p.length)return{type:'dest',d:0};
 let d=Math.hypot(p[0].x-P.x,p[0].z-P.z);for(let k=0;k<p.length;k++){const n=p[k];const inc=k===0?(P.inNode||P.fromNode):p[k-1];if(k===p.length-1)return{type:'dest',d:d};const out=p[k+1];
  if(n.kind==='junction'&&inc){const tt=turnOf(armOf(n,inc),armOf(n,out));return{type:tt,d:Math.max(0,d-n.H)}}const e=edgeBetween(n,out);d+=e?e.len:0}return{type:'follow',d}}

/* road state & rule monitor */
function onEnterNode(n){P.inNode=n;
 if(route&&route.path[0]===n){route.path.shift();while(route.ki<route.keys.length&&route.keys[route.ki]===n)route.ki++;if(route.ki>=route.keys.length&&!route.pull){route.pull=true}}
 if(n.kind!=='junction'||!P.app||P.app.n!==n){P.entry=null;return}
 const arm=P.app.arm,c=n.ctl[arm];P.inArm=arm;
 if(c==='stop'&&(P.app.crossed?P.app.mv:P.app.minV)*3.6>2)fault('STOP',3);
 if(c==='light'){const L=P.app.crossed?P.app.ls:lightState(n,arm,simT);if(L.st==='R'||L.st==='RY')fault('RED_LIGHT',3);else if(L.st==='Y'&&L.age>1.2)fault('AMBER',3)}
 const snap=[];for(const a of AI){if(a.inNode===n)snap.push({arm:a.inArm,out:a.outArm,inN:true,dl:0,v:a.v});else if(a.headNode===n&&a.mode==='edge'){const ar=armOf(n,a.from);snap.push({arm:ar,out:a.outArm,inN:false,dl:a.distLine,v:a.v})}}
 P.entry={n,arm,ind:P.ind||P.app.ind,snap}}
function onExitNode(n,e){const outA=armOf(n,other(e,n));const en=P.entry;
 if(en&&en.n===n){const tt=turnOf(en.arm,outA);
  if((tt==='L'||tt==='R')&&en.ind!==tt)fault('NO_IND',2);else if(tt==='S'&&en.ind&&n.deg>=3)fault('WRONG_IND',2);
  if(tt===P.ind)P.ind=null;
  for(const s of en.snap){if(s.arm===en.arm)continue;if(mustYield(n,en.arm,outA,s.arm,s.out)&&(s.inN||(s.dl<28&&s.v>1.5&&s.dl/s.v<3.2))){fault('YIELD',3);break}}}
 P.entry=null;P.inNode=null;P.inArm=-1;P.outArm=-1;
 if(route&&!route.pull){const nh=other(e,n);if(route.path[0]!==nh){buildPath(nh,n);flash(t('reroute'),2600)}}}
function roadState(dt){let inN=null;for(const n of nodes)if(Math.abs(P.x-n.x)<=n.H&&Math.abs(P.z-n.z)<=n.H){inN=n;break}
 let best=null,bp=1e9;for(const e of edges){const px=P.x-e.a.x,pz=P.z-e.a.z,al=px*e.ux+pz*e.uz;if(al<0||al>e.len)continue;const pp=-px*e.uz+pz*e.ux;if(Math.abs(pp)<bp&&Math.abs(pp)<e.half+8){bp=Math.abs(pp);best={e,al,pp}}}
 if(inN&&!P.inNode)onEnterNode(inN);
 if(!inN&&P.inNode){if(best)onExitNode(P.inNode,best.e);else{P.inNode=null;P.entry=null}}
 if(!inN&&best){const e=best.e;const dot=P.fx*e.ux+P.fz*e.uz;let dirS=P.e===e?P.dirS:(dot>=0?1:-1);if(Math.abs(dot)>.3)dirS=dot>0?1:-1;
  if(P.e!==e){P.e=e;P.prevAl=null;P.limPrev=P.lim}
  const headN=dirS>0?e.b:e.a,fromN=dirS>0?e.a:e.b;
  if(P.dirS!==dirS&&P.headNode&&P.headNode!==headN&&route&&!route.pull&&P.e===e){buildPath(headN,fromN)}
  P.dirS=dirS;P.headNode=headN;P.fromNode=fromN;P.lat=best.pp*dirS;P.al=best.al;
  const toN=dirS>0?e.len-best.al:best.al;P.distLine=toN-headN.H-P.len/2;
  if(headN.kind==='junction'){const arm=armOf(headN,fromN);if(!P.app||P.app.n!==headN)P.app={n:headN,arm,minV:99,ind:null};P.inArm=arm;
   if(P.distLine<16&&P.distLine>-3)P.app.minV=Math.min(P.app.minV,Math.abs(P.v));if(!P.app.crossed&&P.distLine<=0&&P.app.pdl>0){P.app.crossed=true;P.app.ls=lightState(headN,arm,simT);P.app.mv=P.app.minV}if(P.app.crossed&&Math.abs(P.v)<.5)P.app.crossed=false;P.app.pdl=P.distLine;if(P.distLine<45&&P.ind)P.app.ind=P.ind;
   const g=P.ind==='L'?(arm+1)%4:P.ind==='R'?(arm+3)%4:(arm+2)%4;P.outArm=headN.arms[g]?g:-1}else{P.app=null;P.inArm=-1}
  const nl=limitFor(e,S.cls),trav=dirS>0?best.al:e.len-best.al;P.lim=(trav<fromN.H+22&&P.limPrev!==undefined)?(nl==null||P.limPrev==null?null:Math.max(nl,P.limPrev)):nl;if(trav>=fromN.H+22)P.limPrev=undefined;P.zone=e.zone}
 else if(inN){P.headNode=null;P.inNode=inN;P.distLine=0}}

function monitor(dt){if(!P.e)return;const e=P.e,kmh=Math.abs(P.v)*3.6,lim=P.lim;
 // seatbelt
 if(!P.belt&&kmh>5&&!P.beltDone){P.beltDone=true;fault('SEATBELT')}
 // speed
 if(lim!=null){const over=kmh-lim;tmr.sh=over>10?(tmr.sh||0)+dt:0;tmr.s=over>3?(tmr.s||0)+dt:0;if(tmr.sh>1)fault('SPEED_HIGH',6);else if(tmr.s>2.5)fault('SPEED',10)}
 if(P.inNode)return;
 const lat=P.lat;
 if(e.median){if(lat<0)fault('WRONG_WAY',5);
  const lane=lat-e.median/2<LW?0:1;if(lane!==P.lane){if((lane===1&&P.ind!=='L')||(lane===0&&P.ind!=='R'))fault('LANE_NO_IND',6);else P.ind=null;P.lane=lane}
  if(P.v<-1&&P.revIn)fault('REVERSE_MW',4);
  if(lane===1&&P.v>15){const free=!AI.some(a=>a.e===e&&a.to===P.headNode&&a.lane===0&&((a.x-P.x)*P.fx+(a.z-P.z)*P.fz)>-5&&((a.x-P.x)*P.fx+(a.z-P.z)*P.fz)<160);P.keepT=free?P.keepT+dt:0;if(P.keepT>10){fault('KEEP_RIGHT',20);P.keepT=0}}else P.keepT=0;
  for(const a of AI){if(a.e!==e||a.to!==P.headNode)continue;const rel=(a.x-P.x)*P.fx+(a.z-P.z)*P.fz;const pr=P.overT.get(a);if(pr!==undefined&&pr>0&&rel<=0&&lane===0&&a.lane===1&&Math.abs(a.lat-laneLat(e,1))<.5)fault('OVERTAKE_RIGHT',8);P.overT.set(a,rel)}}
 else{if(lat<-.35){P.onLeft+=dt;const ahead=AI.find(a=>a.e===e&&a.to===P.fromNode&&a.mode==='edge'&&((a.x-P.x)*P.fx+(a.z-P.z)*P.fz)>0&&((a.x-P.x)*P.fx+(a.z-P.z)*P.fz)<(e.zone==='r'?130:50));if(ahead&&P.v>2)fault('ONCOMING',5);else if(P.onLeft>(e.zone==='r'?14:2.5)){fault('LEFT_LANE',10);P.onLeft=0}}else P.onLeft=0}
 // crossings
 for(const c of e.cross){if(P.prevAl!=null&&(P.prevAl-c.s)*(P.al-c.s)<=0&&P.prevAl!==P.al&&Math.abs(P.lat)<e.half+.5){if(cBlocked(c))fault('PED',4)}}P.prevAl=P.al;
 // following distance
 const L=leaderGap(P,60);if(P.v>8&&L.gap<P.v*1.0&&L.gap>0){P.tailT+=dt;if(P.tailT>2.5){fault('DISTANCE',12);P.tailT=0}}else P.tailT=0;
 // too slow
 if((e.zone==='r'||e.zone==='m')&&P.distLine>60&&L.gap>80&&!route.pull){const ref=lim==null?130:lim;if(kmh<ref*.45)P.slowT+=dt;else P.slowT=0;if(P.slowT>12){fault('TOO_SLOW',20);P.slowT=0}}else P.slowT=0}

/* collisions */
function obb(a,b){const ax=[[a.fx,a.fz],[-a.fz,a.fx],[b.fx,b.fz],[-b.fz,b.fx]];const dx=b.x-a.x,dz=b.z-a.z;let mo=1e9,mv=null;
 for(const v of ax){const ra=Math.abs(a.fx*v[0]+a.fz*v[1])*a.len/2+Math.abs(-a.fz*v[0]+a.fx*v[1])*a.wid/2,rb=Math.abs(b.fx*v[0]+b.fz*v[1])*b.len/2+Math.abs(-b.fz*v[0]+b.fx*v[1])*b.wid/2;const d=dx*v[0]+dz*v[1];const o=ra+rb-Math.abs(d);if(o<=0)return null;if(o<mo){mo=o;mv=[v[0]*Math.sign(d||1),v[1]*Math.sign(d||1)]}}return{o:mo,v:mv}}
function collide(){for(const a of AI){if(Math.abs(a.x-P.x)>16||Math.abs(a.z-P.z)>16)continue;const r=obb(P,a);if(r){const ahead=(a.x-P.x)*P.fx+(a.z-P.z)*P.fz>0;const myFault=Math.abs(P.v)>1&&(ahead===(P.v>0));P.x-=r.v[0]*r.o;P.z-=r.v[1]*r.o;P.v*=-.2;a.v=0;P.lastHit={type:a.type,ax:a.x,az:a.z,px:P.x,pz:P.z,pv:P.v,av:a.v,myFault,t:simT};if(myFault)fault('COLLISION',4)}}
 for(const c of crossings)for(const p of c.peds){if(p.x==null)continue;const rx=p.x-P.x,rz=p.z-P.z;const al=rx*P.fx+rz*P.fz,la=-rx*P.fz+rz*P.fx;if(Math.abs(al)<P.len/2+.3&&Math.abs(la)<P.wid/2+.3){P.v=0;fault('HIT_PED',4)}}}

/* physics */
let gpPrev={};
function readPad(){const gp=navigator.getGamepads?[...navigator.getGamepads()].find(Boolean):null;if(!gp)return null;const b=i=>gp.buttons[i]&&gp.buttons[i].pressed;const r={st:Math.abs(gp.axes[0])>.12?gp.axes[0]:0,th:gp.buttons[7]?gp.buttons[7].value:0,br:gp.buttons[6]?gp.buttons[6].value:0};
 [[4,'indL'],[5,'indR'],[3,'cam'],[2,'belt'],[9,'pause']].forEach(([i,k])=>{if(b(i)&&!gpPrev[k])action(k);gpPrev[k]=b(i)});return r}
function physics(dt){const sp=P.sp,pad=readPad();
 let th=Math.max(keys.KeyW||keys.ArrowUp||touch.up?1:0,pad?pad.th:0),br=Math.max(keys.KeyS||keys.ArrowDown||touch.down?1:0,pad?pad.br:0);
 let st=((keys.KeyD||keys.ArrowRight||touch.right)?1:0)-((keys.KeyA||keys.ArrowLeft||touch.left)?1:0);if(pad&&pad.st)st=pad.st;
 if(P.auto){st=P.auto.st;th=Math.max(0,P.auto.t);br=P.v>.05||P.auto.rev?Math.max(0,-P.auto.t):0}
 const rate=st===0?3.2:2.2;P.steer+=clamp(st-P.steer,-rate*dt,rate*dt);
 let a=0;if(keys.Space){a=-Math.sign(P.v)*sp.brake;}else if(br>0&&P.v>.3)a=-sp.brake*br;else if(br>0&&sp.aRev)a=P.v>-sp.vRev?-sp.aRev*br:0;else if(th>0)a=P.v<-.3?sp.brake*th:sp.acc*th*(1-Math.max(0,P.v)/sp.vmax);
 a-=.0006*P.v*Math.abs(P.v);if(th===0&&br===0)a-=.35*Math.sign(P.v);
 const surf=classify(P.x+P.fx*P.len*.45,P.z+P.fz*P.len*.45);if(surf==='grass'||surf==='side')a-=1.5*Math.sign(P.v);
 P.revIn=br>0&&P.v<.5;const pv=P.v;P.v+=a*dt;if(th===0&&br===0&&Math.sign(P.v)!==Math.sign(pv)&&pv!==0)P.v=0;if(br>0&&pv>0&&P.v<0)P.v=0;if(Math.abs(P.v)<.05&&th===0&&br===0)P.v=0;
 if(P.v>8&&a<-.82*sp.brake){P.harshT+=dt;if(P.harshT>.4){fault('HARSH',10);P.harshT=0}}else P.harshT=0;
 if(P.ind&&P.indH!=null){let dh=Math.abs(P.h-P.indH)%(2*Math.PI);if(dh>Math.PI)dh=2*Math.PI-dh;if(dh>1.1&&Math.abs(P.steer)<.15){P.ind=null;P.indH=null}}
 const del=P.steer*sp.steer/(1+(Math.abs(P.v)/sp.vk)**2);P.h-=P.v*Math.tan(del)/sp.wb*dt;P.fx=Math.sin(P.h);P.fz=Math.cos(P.h);
 const ox=P.x,oz=P.z;P.x+=P.fx*P.v*dt;P.z+=P.fz*P.v*dt;
 // obstacles: check front & rear corners
 const pts=[[P.len/2,P.wid/2],[P.len/2,-P.wid/2],[-P.len/2,P.wid/2],[-P.len/2,-P.wid/2]];let hit=false,kerb=false,grass=false;
 for(const [l,w] of pts){const x=P.x+P.fx*l-P.fz*w,z=P.z+P.fz*l+P.fx*w;const c=classify(x,z);if(c==='wall')hit=true;else if(c==='side')kerb=true;else if(c==='grass')grass=true}
 if(hit){P.x=ox;P.z=oz;if(Math.abs(P.v)>2.5)fault('CRASH_OBJ',4);P.v*=-.15}
 const cc=classify(P.x,P.z);if(cc==='side'||(kerb&&Math.abs(P.v)>1))fault('CURB',6);if(cc==='grass')fault('OFFROAD',8)}

/* ================= HUD ================= */
const ARW={L:'<path d="M30 42V22H14v7L3 18 14 7v7h24v28z" fill="#ffb627"/>',R:'<path d="M18 42V22h16v7l11-11L34 7v7H10v28z" fill="#ffb627"/>',S:'<path d="M20 44V18h-8L24 4l12 14h-8v26z" fill="#ffb627"/>',follow:'<path d="M14 44c0-14 20-14 20-28V12h-7l9-9 9 9h-7v4c0 18-20 16-20 28z" fill="#ffb627"/>',dest:'<path d="M12 44V5h3v2c8-4 14 4 22 0v18c-8 4-14-4-22 0v19z" fill="#4be38a"/>',U:'<path d="M14 44V18a10 10 0 0 1 20 0v10h7l-10 12-10-12h7V18a4 4 0 0 0-8 0v26z" fill="#ffb627"/>'};
function renderScore(){$('#score').innerHTML=model.hud()}
let lastIns='';
function hud(){const kmh=Math.round(Math.abs(P.v)*3.6);const sp=$('#spd');sp.textContent=kmh;sp.classList.toggle('over',P.lim!=null&&kmh>P.lim+3);
 const ls=$('#limSign');if(P.lim==null){ls.classList.add('adv');ls.textContent='130'}else{ls.classList.remove('adv');ls.textContent=P.lim}
 $('#zone').textContent=P.zone==='m'?(P.lim==null?t('advisory'):t('zMotorway')):P.zone==='r'?t('zRural'):P.zone==='z30'?t('zZ30'):t('zTown');
 const on=Math.floor(simT*2.5)%2===0;$('#indL').classList.toggle('on',P.ind==='L'&&on);$('#indR').classList.toggle('on',P.ind==='R'&&on);
 const bi=$('#beltI');bi.classList.toggle('ok',P.belt);bi.style.display=S.cls==='A'?'none':'';
 let ins=nextInstr();if(ins&&ins.d>600&&ins.type!=='dest')ins={type:'follow',d:ins.d};if(ins){const k=ins.type+(ins.d>400?'':Math.round(ins.d/10));if(k!==lastIns){lastIns=k;$('#iArrow').innerHTML=ARW[ins.type]||ARW.S;
  const lab=ins.type==='L'?t('turnL'):ins.type==='R'?t('turnR'):ins.type==='S'?t('straight'):ins.type==='dest'?t('dest'):ins.type==='U'?t('follow'):t('follow');
  $('#iTxt b').textContent=lab;$('#iTxt span').textContent=ins.type==='dest'&&route.pull?'':t('inM').replace('{d}',Math.round(ins.d/10)*10)}}
 drawMini()}
const mini=$('#mini'),mc=mini.getContext('2d');let bigMap=false;
function drawMini(){const W=mini.width,H=mini.height;mc.clearRect(0,0,W,H);mc.save();
 const sc=bigMap?W/1400:W/420;mc.translate(W/2,H/2);if(bigMap){mc.scale(sc,sc);mc.translate(-200,-200)}else{mc.scale(sc,sc);mc.translate(-P.x,-P.z)}
 mc.lineCap='round';mc.strokeStyle='#3b4670';for(const e of edges){mc.lineWidth=e.half*2;mc.beginPath();mc.moveTo(e.a.x,e.a.z);mc.lineTo(e.b.x,e.b.z);mc.stroke()}
 if(route&&route.path.length){mc.strokeStyle='#ffb627';mc.lineWidth=bigMap?10:4.5;mc.beginPath();mc.moveTo(P.x,P.z);for(const n of route.path)mc.lineTo(n.x,n.z);mc.stroke()}
 for(const h of lightHeads){const st=lightState(h.n,h.d,simT).st;mc.fillStyle=st==='G'?'#2bff7a':st==='Y'?'#ffb000':'#ff3030';mc.beginPath();mc.arc(h.n.x+AV[h.d][0]*10,h.n.z+AV[h.d][1]*10,bigMap?6:2.4,0,7);mc.fill()}
 mc.fillStyle='#c9d3f5';for(const a of AI){mc.fillRect(a.x-2,a.z-2,bigMap?9:4,bigMap?9:4)}
 mc.translate(P.x,P.z);mc.rotate(-P.h+Math.PI);const k=bigMap?14:6;mc.fillStyle='#4fd8ff';mc.beginPath();mc.moveTo(0,-k*1.4);mc.lineTo(k*.9,k);mc.lineTo(-k*.9,k);mc.closePath();mc.fill();mc.restore()}

/* camera */
const camPos=new THREE.Vector3(),camLook=new THREE.Vector3();
function updCam(dt,snap){const sp=P.sp;let px,py,pz,lx,ly,lz;
 if(camMode===0){px=P.x-P.fx*sp.cd;pz=P.z-P.fz*sp.cd;py=sp.ch;lx=P.x+P.fx*6;lz=P.z+P.fz*6;ly=1.3}
 else if(camMode===1){const eh=S.cls==='C'||S.cls==='D'?2.6:S.cls==='A'?1.5:1.2;const fw=S.cls==='D'?sp.len/2-1:S.cls==='C'?sp.len/2-1.2:.2;px=P.x+P.fx*fw;pz=P.z+P.fz*fw;py=eh;lx=P.x+P.fx*40;lz=P.z+P.fz*40;ly=eh-.6}
 else{px=P.x+.01;pz=P.z+.01;py=75;lx=P.x;lz=P.z;ly=0}
 camera.up.set(0,1,0);if(camMode===2)camera.up.set(0,0,-1);
 const k=snap||camMode!==0?1:1-Math.exp(-dt*7);camPos.lerp(new THREE.Vector3(px,py,pz),k);if(snap)camPos.set(px,py,pz);camLook.lerp(new THREE.Vector3(lx,ly,lz),snap?1:1-Math.exp(-dt*10));
 camera.position.copy(camPos);camera.lookAt(camLook);P.mesh.g.visible=!(camMode===1&&S.cls!=='A')}

/* audio */
let ac=null,eng=null,engG=null,lp=null;
function audioInit(){if(ac)return;try{ac=new (window.AudioContext||window.webkitAudioContext)();eng=ac.createOscillator();eng.type='sawtooth';lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=600;engG=ac.createGain();engG.gain.value=0;eng.connect(lp).connect(engG).connect(ac.destination);eng.start()}catch(e){ac=null}}
function beep(f,d){if(!ac||muted)return;const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;o.type='square';g.gain.setValueAtTime(.08,ac.currentTime);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+d);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+d)}
let tickPrev=false;
function audioTick(){if(!ac)return;const base=S.cls==='C'||S.cls==='D'?32:S.cls==='A'?70:45;const gear=Math.abs(P.v)%12;const f=base+gear*9+Math.abs(P.v)*1.2;eng.frequency.setTargetAtTime(f,ac.currentTime,.05);const live=state==='drive'&&!paused&&!examEnd&&!muted&&P.ok;engG.gain.setTargetAtTime(live?.035:0,ac.currentTime,live?.1:.03);if(!live){tickPrev=false;return}
 const on=P.ind&&Math.floor(simT*2.5)%2===0;if(on!==tickPrev&&P.ind)beep(on?1800:1400,.02);tickPrev=on}

/* time of day */
const HDR={};function loadHDR(){if(!THREE.RGBELoader)return;const Ld=new THREE.RGBELoader().setDataType(THREE.HalfFloatType);for(const [k,key] of [['d','hdrDay'],['n','hdrNight']])Ld.load(ASSETS[key],t=>{t.mapping=THREE.EquirectangularReflectionMapping;HDR[k]=t;if((k==='n')===(S.time==='night'))setTime()})}
function buildEnv(){const n=S.time==='night';const hd=HDR[n?'n':'d'];const tex=hd||canvasTex(1024,512,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);if(n){gr.addColorStop(0,'#03050b');gr.addColorStop(.42,'#0e1838');gr.addColorStop(.49,'#3b2d34');gr.addColorStop(.51,'#16171b');gr.addColorStop(1,'#060708')}else{gr.addColorStop(0,'#3d78c4');gr.addColorStop(.46,'#d8e8f6');gr.addColorStop(.5,'#a7adb3');gr.addColorStop(.53,'#5a5f64');gr.addColorStop(1,'#2e3134')}g.fillStyle=gr;g.fillRect(0,0,w,h);
 if(n){for(let i=0;i<160;i++){g.fillStyle=Math.random()<.75?'#ffc77a':'#a8dcff';const x=Math.random()*w,y=h*(.36+Math.random()*.13);g.fillRect(x,y,3+Math.random()*16,2+Math.random()*5)}g.fillStyle='rgba(255,170,90,.5)';for(let i=0;i<14;i++){g.beginPath();g.arc(Math.random()*w,h*.3,10,0,7);g.fill()}}else{const sg=g.createRadialGradient(w*.28,h*.16,0,w*.28,h*.16,60);sg.addColorStop(0,'#ffffff');sg.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sg;g.fillRect(0,0,w,h*.5);for(let i=0;i<40;i++){g.fillStyle='rgba(60,66,74,.8)';const x=Math.random()*w,bh=h*(.02+Math.random()*.08);g.fillRect(x,h*.5-bh,20+Math.random()*60,bh)}}});
 tex.mapping=THREE.EquirectangularReflectionMapping;const pm=new THREE.PMREMGenerator(renderer);const rt=pm.fromEquirectangular(tex);pm.dispose();if(!hd)tex.dispose();if(ENV)ENV.dispose();ENV=rt.texture;
 scene.traverse(o=>{const ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];for(const m of ms){if(m.userData&&m.userData.env){m.envMap=ENV;m.needsUpdate=true}}});for(const k in VM)if(VM[k].userData.env){VM[k].envMap=ENV;VM[k].needsUpdate=true}MAT.asph.envMap=MAT.asphD.envMap=ENV;MAT.asph.needsUpdate=MAT.asphD.needsUpdate=true;
 scene.traverse(o=>{if(o.userData&&o.userData.glow)o.visible=n})}
const skyTex={};function sky(n){const k=n?'n':'d';if(!skyTex[k])skyTex[k]=canvasTex(4,512,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);if(n){gr.addColorStop(0,'#04060f');gr.addColorStop(.55,'#121a3c');gr.addColorStop(.8,'#2a2244');gr.addColorStop(1,'#4a3038')}else{gr.addColorStop(0,'#3f7cc8');gr.addColorStop(.75,'#9cc6ea');gr.addColorStop(1,'#d6e6f2')}g.fillStyle=gr;g.fillRect(0,0,w,h)});return skyTex[k]}
function setTime(){const n=S.time==='night';scene.background=HDR[n?'n':'d']||sky(n);renderer.toneMappingExposure=n?1.0:.95;scene.fog.color.copy(L2(n?0x2a2633:0xc4c9cc));MAT.asph.roughness=MAT.asphD.roughness=n?.38:.7;MAT.asph.envMapIntensity=MAT.asphD.envMapIntensity=n?.9:.45;scene.fog.near=n?60:150;scene.fog.far=n?620:1100;
 hemi.intensity=n?.45:1.0;MAT.side.color.copy(L2(n?0x55585f:0x9a9ca3));hemi.color.copy(L2(n?0x7f92d0:0xdde8ff));hemi.groundColor.copy(L2(n?0x2a2018:0x3a3228));sun.intensity=n?.35:1.1;sun.color.copy(L2(n?0x9fb2ee:0xfff4e0));glowIM.visible=n;MAT.lampHead.color.setHex(n?0xffd7a0:0x9a9a9a);
 for(const m of bMats){if(m.userData.photo)continue;m.emissiveIntensity=n?1:0;m.envMapIntensity=n?.12:.9}applyPhotoTime();MAT.side.envMapIntensity=n?.15:.6;headL.intensity=n?2.4:0;buildEnv()}

/* ================= game flow ================= */
document.addEventListener('visibilitychange',()=>{if(!ac)return;if(document.hidden)ac.suspend();else ac.resume()});
function startGame(){audioInit();if(ac&&ac.state==='suspended')ac.resume();
 $('#menu').hidden=true;$('#result').hidden=true;$('#pause').hidden=true;$('#hud').hidden=false;
 conflictCache.clear();buildSigns();setTime();P.ok=false;pickStart();resetPlayer();spawnAI();simT=0;log=[];cool={};tmr={};examEnd=false;paused=false;model=makeModel();
 linearize(scene);newRoute(P.start[1],P.start[0]);state='drive';updCam(0,true);renderScore();lastIns='';
 $('#who').innerHTML=`<span class="flag ${S.cc==='fr'?'':'h'}">${S.cc==='de'?'<i style="background:#111"></i><i style="background:#d00"></i><i style="background:#ffce00"></i>':S.cc==='fr'?'<i style="background:#0055a4"></i><i style="background:#fff"></i><i style="background:#ef4135"></i>':'<i style="background:#fff"></i><i style="background:#00966e"></i><i style="background:#d62612"></i>'}</span>${t(S.cls)} <small>· ${t(S.mode)}</small>`;
 const h=$('#hint');h.textContent=S.cls==='A'?t('keys'):t('belt');h.style.opacity=1;setTimeout(()=>h.style.opacity=0,9000);if(S.cls!=='A')flash(t('belt'),3000)}
function endExam(ok){if(state!=='drive')return;state='result';const passed=ok&&model.pass();const rc=$('#resCard');
 const reason=model.reason?(model.reason.startsWith('S:')?t('rSerious')+ft(model.reason.slice(2))[0]:model.reason==='accum'?t('rAccum'):model.reason==='low'?t('rLow'):t('rPts')):'';
 let sum='';if(S.cc==='fr'){sum=`<table><thead><tr><th>${t('skill')}</th><th class="n">${t('pts')}</th></tr></thead><tbody>${CATS.map(([k,m])=>`<tr><td>${CATN[k][S.lang]}</td><td class="n">${model.pts[k]} / ${m}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="n"><b>${model.total()} / 31</b>${model.elim?' · E':''}</td></tr></tbody></table>`}
 else sum=`<div id="score2" style="margin:0 0 10px">${model.hud()}</div>`;
 const rows=log.map(l=>{const [ti,ex]=ft(l.code);const mm=Math.floor(l.t/60),ss=String(Math.floor(l.t%60)).padStart(2,'0');return`<tr><td class="n">${mm}:${ss}</td><td>${ti}<small>${ex}</small></td><td><span class="sev ${l.sev}">${sevName(l.sev)}</span></td></tr>`}).join('');
 rc.innerHTML=`<h2 class="${passed?'ok':'no'}">${passed?t('pass'):t('fail')}</h2><p class="sub">${ok?t('complete'):t('stopped')}${reason?' — '+reason:''}</p>${sum}<h3 style="margin:18px 0 6px">${t('faults')}</h3>${log.length?`<table><thead><tr><th class="n">${t('when')}</th><th>${t('fault')}</th><th>${t('sev')}</th></tr></thead><tbody>${rows}</tbody></table>`:`<p class="sub">${t('noFaults')}</p>`}<div class="btns"><button class="pri" id="bRetry2">${t('retry')}</button><button id="bKeep">${t('keep')}</button><button id="bMenu2">${t('menu')}</button></div>`;
 $('#result').hidden=false;$('#bRetry2').onclick=startGame;$('#bMenu2').onclick=toMenu;$('#bKeep').onclick=()=>{$('#result').hidden=true;S.mode='practice';model=makeModel();renderScore();state='drive';examEnd=false;newRoute(P.headNode||G[2][2],P.fromNode);$('#who small').textContent='· '+t('practice')};$('#bRetry2').focus()}
function toMenu(){state='menu';paused=false;$('#hud').hidden=true;$('#result').hidden=true;$('#pause').hidden=true;$('#menu').hidden=false;P.ok=false;if(P.mesh)P.mesh.g.visible=false;camera.up.set(0,1,0);applyText()}
function setPause(p){if(state!=='drive')return;paused=p;$('#pause').hidden=!p;if(p)$('#bResume').focus()}
function action(k){if(state!=='drive')return;if(k==='indL'){P.ind=P.ind==='L'?null:'L';P.indH=P.h}else if(k==='indR'){P.ind=P.ind==='R'?null:'R';P.indH=P.h}else if(k==='belt'){if(S.cls!=='A'){P.belt=!P.belt;beep(P.belt?900:500,.06)}}else if(k==='cam'){camMode=(camMode+1)%3;updCam(0,true)}else if(k==='pause')setPause(!paused);else if(k==='map'){bigMap=!bigMap;mini.classList.toggle('big',bigMap)}else if(k==='mute'){muted=!muted;flash(muted?t('mute'):t('unmute'),900)}}
addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)&&state==='drive')e.preventDefault();if(e.repeat)return;keys[e.code]=true;
 const m={KeyQ:'indL',KeyE:'indR',KeyB:'belt',KeyC:'cam',KeyM:'map',KeyN:'mute',Escape:'pause',KeyP:'pause'};if(m[e.code])action(m[e.code])});
addEventListener('keyup',e=>{keys[e.code]=false});addEventListener('blur',()=>{for(const k in keys)keys[k]=false});
document.querySelectorAll('.tb').forEach(b=>{const k=b.dataset.k;const hold=['left','right','up','down'].includes(k);b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(hold){touch[k]=true;b.classList.add('on')}else action(k)});const up=()=>{touch[k]=false;b.classList.remove('on')};b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up)});
$('#pauseBtn').addEventListener('click',()=>setPause(true));$('#bResume').onclick=()=>setPause(false);$('#bRetry1').onclick=startGame;$('#bMenu1').onclick=toMenu;
$('#startBtn').addEventListener('click',startGame);
bindSeg('#segCountry','cc',()=>{buildSigns();linearize(scene)});bindSeg('#segLang','lang');bindSeg('#segVeh','cls');bindSeg('#segMode','mode');bindSeg('#segTime','time',setTime);bindSeg('#segRoute','route');
applyText();buildSigns();setTime();spawnAI();linearize(scene);loadHDR();

/* ================= loop ================= */
let last=performance.now(),ang=0;
function step(dt){simT+=dt;updPeds(dt);for(const a of AI)updAI(a,dt);
 if(state==='drive'&&!examEnd){physics(dt);roadState(dt);collide();monitor(dt);
  if(route&&route.pull&&!P.inNode&&P.e&&Math.abs(P.v)<.3&&P.lat>0){P.stopT+=dt;if(P.stopT>1){if(S.mode==='exam')endExam(true);else{flash(t('newRoute'));newRoute(P.headNode,P.fromNode)}P.stopT=0}}else P.stopT=0}
 else if(state==='drive'){P.v*=.95}}
function frame(now){requestAnimationFrame(frame);let dt=Math.min(.05,(now-last)/1000);last=now;
 if(state==='menu'){step(dt);ang+=dt*.05;const cx=200+Math.cos(ang)*260,cz=200+Math.sin(ang)*260;camera.position.set(cx,95,cz);camera.up.set(0,1,0);camera.lookAt(200,0,200)}
 else if(state==='drive'&&!paused){const n=Math.ceil(dt/(1/60));for(let i=0;i<n;i++)step(dt/n);
  P.mesh.g.position.set(P.x,0,P.z);P.mesh.g.rotation.set(0,P.h,S.cls==='A'?-P.steer*Math.min(1,Math.abs(P.v)/12)*.35:0);
  const on=Math.floor(simT*2.5)%2===0;P.mesh.iL.color.setHex(P.ind==='L'&&on?0xffa000:0x3a2600);P.mesh.iR.color.setHex(P.ind==='R'&&on?0xffa000:0x3a2600);{const bk=keys.KeyS||keys.ArrowDown||touch.down||(P.auto&&P.auto.t<0);P.mesh.tail.color.setHex(bk?0xff1a1a:0x6a0000);P.mesh.tailGlow.opacity=bk?1:.4}
  headL.position.set(P.x+P.fx*P.len/2,1.2,P.z+P.fz*P.len/2);headL.target.position.set(P.x+P.fx*30,0,P.z+P.fz*30);
  updCam(dt);hud()}
 audioTick();
 updateLights();renderer.render(scene,camera)}
requestAnimationFrame(frame);
window.__lr={SIGN,MAT,data:{T,F,SEV,FRCAT,CATS,CATN,SCORE,CO,SPEC,PAL},lightHeads,buildSigns,linearize,get signGroup(){return signGroup},vehMesh,scene,camera,renderer,P,AI,nodes,edges,S,G,step,classify,mustYield,conflict,lightState,bez,bezAt,laneLat,armOf,turnOf,limitFor,cBlocked,crossings,get simT(){return simT},set simT(v){simT=v},start:startGame,fault,get model(){return model},get route(){return route},get log(){return log},get gain(){return engG?engG.gain.value:null},endExam,get state(){return state},keys};
}
