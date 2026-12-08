DO $$
DECLARE r record; sid uuid; lid uuid; hid uuid; aid uuid; mid uuid; kid uuid; ko timestamptz; added int:=0; skipped int:=0;
BEGIN
SELECT id INTO sid FROM public.sports WHERE slug='football';
IF sid IS NULL THEN RAISE EXCEPTION 'Football missing'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended('supplied-fixtures-2026-11-12',0));
PERFORM set_config('sportwin.manual_fixture_batch','on',true);
FOR r IN SELECT * FROM (VALUES
('International','U23 Friendly Games','Thailand U23','Qatar U23','11:00',3.10,3.20,2.15),
('Australia','Australian Championship','APIA Leichhardt','Adelaide City FC','11:30',1.28,5.76,8.07),
('Malaysia','Malaysia Presidents Cup U20','Kuala Lumpur City FC U20','Kuching City U20','11:45',1.34,4.47,8.26),
('Republic of Korea','WK-League','Hwacheon KSPO FC Women','Gyeongju FC Women','13:00',1.77,3.57,4.09),
('International','Club Friendly Games','Hannover 96','TSV Havelse','14:00',1.24,5.98,9.65),
('International','U23 Friendly Games','Singapore U23','Vietnam U23','15:00',15.00,6.75,1.18),
('Denmark','Denmark Future Cup','Viborg FF Reserves','Vejle BK Reserves','15:00',1.88,4.34,3.16),
('Egypt','2nd Division','FC Masar','El Terasanah','15:30',2.14,2.94,3.66),
('Egypt','2nd Division','Al Nasr Cairo','Pharco FC','15:30',2.79,3.03,2.55),
('Egypt','2nd Division','Delta United FC','El Sekka El Hadid','15:30',3.70,3.03,2.09),
('Egypt','2nd Division','El Entag El Harby','Baladiyyat AL Mehalla','15:30',2.55,2.79,3.03),
('Egypt','2nd Division','Dayrout','Proxy SC','15:30',4.33,3.03,1.93),
('Uganda','Premier League','Kigezi Homeboyz FC','Vipers SC','16:00',5.96,3.52,1.52),
('International','U21 Friendly Games','Scotland U21','Ukraine U21','16:00',3.03,3.67,2.18),
('International','U19 European Championship, Qualification','Germany U19','Sweden U19','16:00',1.48,4.30,5.20),
('International','U21 UEFA European Championship, Qualification','Iceland U21','Greece U21','16:00',3.00,3.44,2.30),
('International','Club Friendly Games','Borussia Monchengladbach','Standard Liege','16:00',1.68,4.31,4.31),
('International','U21 Friendly Games','Serbia U21','North Macedonia U21','16:00',1.33,5.50,8.06),
('Jordan','Jordan 1st Division','Maan SC','Al Yarmouk','16:00',4.10,3.25,1.82),
('Oman','Oman Professional League Cup','Oman Club','Al-Nasr','16:50',2.36,3.15,2.95),
('Oman','Oman Professional League Cup','Sur Club','Dhofar Club','16:50',2.65,3.14,2.60),
('Oman','Oman Professional League Cup','Samail','Bahla','16:55',3.54,3.63,1.92),
('Argentina','Primera Division, Women','Boca Juniors Women','Social Atletico Television Women','17:00',1.49,3.96,6.33),
('Jordan','Jordan 1st Division','Al-Ahly Amman','Amman FC','18:00',2.15,3.15,3.15),
('International','U19 European Championship, Qualification','Portugal U19','Lithuania U19','18:00',1.02,13.00,22.00),
('Jordan','Jordan 1st Division','Al Aqaba','Hay AL Amir Hassan','18:00',4.30,3.50,1.72),
('International','Africa Cup of Nations, Qualification','Ghana','Somalia','18:00',1.05,13.85,36.50),
('International','Africa Cup of Nations, Qualification','Equatorial Guinea','Zimbabwe','19:00',2.56,3.04,3.03),
('International','Africa Cup of Nations, Qualification','Guinea','Eritrea','19:00',1.24,6.24,12.17),
('International','U20 Friendly Games','France U20','Denmark U20','19:00',1.53,4.32,5.18),
('International','Africa Cup of Nations, Qualification','Congo DR','Sierra Leone','19:00',1.21,6.43,14.51),
('International','U20 Friendly Games','Italy U20','Portugal U20','19:00',2.41,3.38,2.70),
('International','Africa Cup of Nations, Qualification','Madagascar','Guinea-Bissau','19:00',3.20,3.22,2.34),
('International','Int. Friendly Games','Lithuania','Suriname','20:00',2.74,3.19,2.69),
('International','UEFA Europa Cup, Women','SCU Torreense Women','Sparta Prague Women','20:00',1.59,4.23,5.11),
('International','UEFA Nations League','Armenia','Cyprus','20:00',2.57,3.34,3.02),
('International','UEFA Nations League','Turkiye','Belgium','20:00',3.80,4.14,1.94),
('Spain','Copa del Rey','Calvo Sotelo Puertollano','Albacete Balompie','20:30',5.62,4.42,1.55),
('International','UEFA Champions League Women','FC Barcelona Women','Arsenal WFC Women','20:45',1.20,6.40,9.00),
('Argentina','Primera Division, Women','CA San Lorenzo de Almagro Women','Union de Santa Fe Women','21:00',1.14,7.34,14.88),
('Argentina','Primera Division, Women','CA Banfield Women','CA River Plate (ARG) Women','21:00',2.40,3.17,2.87),
('Argentina','Liga Profesional, Reserves','CA Barracas Central Reserve','Argentinos Juniors Reserve','21:00',2.63,2.91,2.58),
('Argentina','Primera Division, Women','Ferro Carril Oeste Women','Atletico Lanus Women','21:00',1.63,3.67,5.16),
('Spain','U19 Division de Honor Juvenil','Elche CF U19','Patacona CF U19','21:00',1.31,4.98,7.86),
('Spain','Copa del Rey','CD Tarancon','Levante UD','21:00',24.70,11.58,1.08),
('El Salvador','Primera Division, Reserves, Apertura','CD Aguila U20','Municipal Limeno U20','21:00',1.40,4.60,6.00)
) AS x(country,league,home,away,local_time,p1,px,p2)
LOOP
ko:=('2026-11-12 '||r.local_time||':00+03')::timestamptz;
IF ko<=now() THEN skipped:=skipped+1; CONTINUE; END IF;
SELECT id INTO lid FROM public.leagues WHERE sport_id=sid AND lower(country)=lower(r.country) AND lower(name)=lower(r.league) ORDER BY id LIMIT 1;
IF lid IS NULL THEN INSERT INTO public.leagues(sport_id,name,country,active) VALUES(sid,r.league,r.country,true) RETURNING id INTO lid; END IF;
SELECT id INTO hid FROM public.teams WHERE sport_id=sid AND lower(trim(name))=lower(r.home) ORDER BY id LIMIT 1;
IF hid IS NULL THEN INSERT INTO public.teams(sport_id,name) VALUES(sid,r.home) RETURNING id INTO hid; END IF;
SELECT id INTO aid FROM public.teams WHERE sport_id=sid AND lower(trim(name))=lower(r.away) ORDER BY id LIMIT 1;
IF aid IS NULL THEN INSERT INTO public.teams(sport_id,name) VALUES(sid,r.away) RETURNING id INTO aid; END IF;
SELECT id INTO mid FROM public.matches WHERE home_team_id=hid AND away_team_id=aid AND kickoff_at=ko ORDER BY id LIMIT 1;
IF mid IS NOT NULL THEN skipped:=skipped+1; CONTINUE; END IF;
INSERT INTO public.matches(league_id,home_team_id,away_team_id,kickoff_at,status,published) VALUES(lid,hid,aid,ko,'upcoming',true) RETURNING id INTO mid;
INSERT INTO public.markets(match_id,name,status,sort) VALUES(mid,'1X2','open',1) RETURNING id INTO kid;
INSERT INTO public.odds(market_id,label,price,sort) VALUES(kid,'1',r.p1,1),(kid,'X',r.px,2),(kid,'2',r.p2,3);
added:=added+1;
END LOOP;
PERFORM set_config('sportwin.manual_fixture_batch','off',true);
INSERT INTO public.audit_logs(action,entity,details) VALUES('supplied_screenshot_import','matches',jsonb_build_object('source','six November 12 2026 screenshots','date','2026-11-12','added',added,'skipped',skipped));
END $$;