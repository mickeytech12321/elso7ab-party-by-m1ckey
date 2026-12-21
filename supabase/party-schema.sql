-- Elso7ab Party schema (idempotent). Project tggilftggqetcxiadxwd.
-- Contract: takeover/docs/realtime-contract.md

create table if not exists public.party_packs (
  id text primary key,
  kind text not null check (kind in ('autobus','trivia')),
  name text not null,
  emoji text not null default '',
  blurb text not null default '',
  categories jsonb not null default '[]'::jsonb,
  published boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.party_questions (
  id text primary key,
  pack_id text not null references public.party_packs(id) on delete cascade,
  question text not null,
  answer text not null,
  accepted jsonb not null default '[]'::jsonb,
  hint text,
  sort int not null default 0,
  published boolean not null default true
);

create table if not exists public.party_matches (
  id uuid primary key,
  room_code text not null,
  mode text not null check (mode in ('autobus','trivia')),
  pack_id text not null,
  host_id uuid not null,
  winner_id uuid,
  settings jsonb not null default '{}'::jsonb,
  rounds jsonb not null default '[]'::jsonb,
  started_at timestamptz,
  finished_at timestamptz
);

create table if not exists public.party_match_players (
  match_id uuid not null references public.party_matches(id) on delete cascade,
  player_id uuid not null,
  display_name text not null default '',
  score int not null default 0,
  rank int not null default 0,
  is_winner boolean not null default false,
  primary key (match_id, player_id)
);

create index if not exists party_match_players_player_idx on public.party_match_players(player_id);
create index if not exists party_matches_finished_idx on public.party_matches(finished_at);
create index if not exists party_questions_pack_idx on public.party_questions(pack_id);

alter table public.party_packs enable row level security;
alter table public.party_questions enable row level security;
alter table public.party_matches enable row level security;
alter table public.party_match_players enable row level security;

-- Participant check without RLS recursion (security definer bypasses RLS inside).
create or replace function public.party_is_participant(mid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.party_match_players p where p.match_id = mid and p.player_id = auth.uid()) $$;

drop policy if exists party_packs_read on public.party_packs;
create policy party_packs_read on public.party_packs
  for select to anon, authenticated using (published);

drop policy if exists party_questions_read on public.party_questions;
create policy party_questions_read on public.party_questions
  for select to anon, authenticated using (published);

drop policy if exists party_matches_read on public.party_matches;
create policy party_matches_read on public.party_matches
  for select to authenticated using (public.party_is_participant(id));

drop policy if exists party_match_players_read on public.party_match_players;
create policy party_match_players_read on public.party_match_players
  for select to authenticated using (public.party_is_participant(match_id));
-- No client write policies: all writes go through the Worker service key.

-- Seed (upsert)
insert into public.party_packs (id, kind, name, emoji, blurb, categories, published, sort) values
('autobus-classic', 'autobus', 'الكلاسيك 🎲', '🎲', 'الكلاسيكيات اللي كلنا عارفينها: اسم وحيوان ونبات وبلد', '[{"id":"c1","name":"اسم ولد","emoji":"👦","group":"name"},{"id":"c2","name":"اسم بنت","emoji":"👧","group":"name"},{"id":"c3","name":"حيوان","emoji":"🐕","group":"animal"},{"id":"c4","name":"نبات","emoji":"🌿","group":"plant"},{"id":"c5","name":"جماد","emoji":"🪨","group":"object"},{"id":"c6","name":"بلد","emoji":"🇪🇬","group":"country"},{"id":"c7","name":"مهنة","emoji":"👨‍💼","group":"job"}]'::jsonb, true, 0),
('autobus-egypt', 'autobus', 'مصر على الآخر 🇪🇬', '🇪🇬', 'مصري على الآخر: أكلة ومحافظة وفيلم ولاعب كورة', '[{"id":"c1","name":"أكلة مصرية","emoji":"🍛","group":"food"},{"id":"c2","name":"محافظة","emoji":"📍","group":"country"},{"id":"c3","name":"فيلم مصري","emoji":"🎥","group":"movie"},{"id":"c4","name":"ممثل","emoji":"👨‍🎤","group":"person"},{"id":"c5","name":"أغنية","emoji":"🎵","group":"song"},{"id":"c6","name":"لاعب كورة","emoji":"⚽","group":"job"},{"id":"c7","name":"مكان في مصر","emoji":"🕌","group":"place"}]'::jsonb, true, 1),
('autobus-food', 'autobus', 'أكل وشرب 🍽️', '🍽️', 'كل اللي يتاكل ويتشرب: أكلة ومشروب وفاكهة وحلو', '[{"id":"c1","name":"أكلة","emoji":"🍲","group":"food"},{"id":"c2","name":"مشروب","emoji":"🥤","group":"drink"},{"id":"c3","name":"فاكهة","emoji":"🍎","group":"fruit"},{"id":"c4","name":"خضار","emoji":"🥦","group":"veg"},{"id":"c5","name":"حلو","emoji":"🍰","group":"dessert"},{"id":"c6","name":"مطبخ عالمي","emoji":"🌍","group":"object"},{"id":"c7","name":"اسم مشروب رمضاني","emoji":"🕌","group":"misc"}]'::jsonb, true, 2),
('autobus-animal', 'autobus', 'عالم الحيوان 🦁', '🦁', 'عالم الحيوان كله: بري وطيور وبحري وأليف', '[{"id":"c1","name":"حيوان بري","emoji":"🦁","group":"animal"},{"id":"c2","name":"طائر","emoji":"🦜","group":"animal"},{"id":"c3","name":"حيوان بحري","emoji":"🐟","group":"animal"},{"id":"c4","name":"حشرة","emoji":"🐛","group":"animal"},{"id":"c5","name":"حيوان أليف","emoji":"🐱","group":"animal"},{"id":"c6","name":"حيوان مفترس","emoji":"🧚","group":"misc"},{"id":"c7","name":"طائر مش بيطير","emoji":"👹","group":"misc"}]'::jsonb, true, 3),
('autobus-cinema', 'autobus', 'سينما ومسلسلات 🎬', '🎬', 'أفلام ومسلسلات وممثلين ومخرجين من مصر والعالم', '[{"id":"c1","name":"اسم فيلم","emoji":"🎥","group":"movie"},{"id":"c2","name":"اسم ممثل","emoji":"👨‍🎤","group":"person"},{"id":"c3","name":"اسم ممثلة","emoji":"👩‍🎤","group":"person"},{"id":"c4","name":"اسم مسلسل","emoji":"📺","group":"series"},{"id":"c5","name":"شخصية مشهورة","emoji":"🌟","group":"person"},{"id":"c6","name":"أغنية فيلم","emoji":"🎵","group":"song"},{"id":"c7","name":"مخرج","emoji":"🎬","group":"misc"}]'::jsonb, true, 4),
('trivia-general', 'trivia', 'معلومات عامة 🧠', '🧠', 'سؤال وجواب في العلوم والجغرافيا والتاريخ.. يالّا ورّينا معلوماتك!', '[]'::jsonb, true, 100),
('trivia-egypt', 'trivia', 'مصر 🇪🇬', '🇪🇬', 'عن المحافظات، الفراعنة، المعالم التاريخية وأكلات أم الدنيا الأصيلة!', '[]'::jsonb, true, 101),
('trivia-football', 'trivia', 'كورة ⚽', '⚽', 'عن أساطير المستديرة، أرقام المونديال القياسية وتاريخ الساحرة المستديرة.', '[]'::jsonb, true, 102),
('trivia-movies', 'trivia', 'أفلام ومسلسلات 🎬', '🎬', 'من كلاسيكيات السينما المصرية ونجوم الشاشة لأضخم الأعمال العالمية!', '[]'::jsonb, true, 103)
on conflict (id) do update set kind=excluded.kind, name=excluded.name, emoji=excluded.emoji, blurb=excluded.blurb, categories=excluded.categories, published=excluded.published, sort=excluded.sort;

insert into public.party_questions (id, pack_id, question, answer, accepted, hint, sort, published) values
('trivia-general-1', 'trivia-general', 'أكبر كوكب في المجموعة الشمسية من حيث الحجم؟', 'المشتري', '["المشتري","مشتري","كوكب المشتري"]'::jsonb, 'حجمه أكبر من كل كواكب المجموعة الشمسية الباقية متجمعة.', 0, true),
('trivia-general-2', 'trivia-general', 'أطول نهر في العالم؟', 'النيل', '["النيل","نهر النيل","نيل"]'::jsonb, 'طوله حوالي 6650 كيلومتر ويمر في 11 دولة أفريقية.', 1, true),
('trivia-general-3', 'trivia-general', 'أسرع حيوان بري على كوكب الأرض؟', 'الفهد', '["الفهد","فهد","الشيتا"]'::jsonb, 'سرعته ممكن توصل لأكثر من 100 كم في الساعة في ثواني معدودة.', 2, true),
('trivia-general-4', 'trivia-general', 'كم عدد قارات العالم؟', '7', '["7","٧","سبعة"]'::jsonb, 'آسيا، أفريقيا، أوروبا، أمريكا الشمالية والجنوبية، أستراليا، والقطبية الجنوبية.', 3, true),
('trivia-general-5', 'trivia-general', 'أكبر محيط على وجه الأرض من حيث المساحة؟', 'المحيط الهادي', '["المحيط الهادي","الهادي","المحيط الهادئ"]'::jsonb, null, 4, true),
('trivia-general-6', 'trivia-general', 'ما هو العنصر الكيميائي اللي رمزه O في الجدول الدوري؟', 'الأكسجين', '["الأكسجين","أكسجين","الاكسجين"]'::jsonb, 'ضروري لتنفس الكائنات الحية وبيشكل حوالي 21% من الهواء.', 5, true),
('trivia-general-7', 'trivia-general', 'عاصمة دولة اليابان؟', 'طوكيو', '["طوكيو","مدينة طوكيو"]'::jsonb, null, 6, true),
('trivia-general-8', 'trivia-general', 'أصغر وحدة بنائية ووظيفية في جسم الكائن الحي؟', 'الخلية', '["الخلية","خلية"]'::jsonb, 'اكتشفها العالم روبرت هوك سنة 1665 باستخدام المجهر.', 7, true),
('trivia-general-9', 'trivia-general', 'أعلى قمة جبلية فوق سطح البحر في العالم؟', 'إيفرست', '["إيفرست","جبل إيفرست","ايفرست"]'::jsonb, 'يصل ارتفاعها إلى حوالي 8848 متراً فوق سطح البحر.', 8, true),
('trivia-general-10', 'trivia-general', 'كوكب في المجموعة الشمسية بيلقب بـ «الكوكب الأحمر»؟', 'المريخ', '["المريخ","مريخ","كوكب المريخ"]'::jsonb, 'لونه مائل للحمرة بسبب انتشار أكسيد الحديد على سطحه.', 9, true),
('trivia-general-11', 'trivia-general', 'كم عدد أسنان الإنسان البالغ الطبيعية كاملة بضروس العقل؟', '32', '["32","٣٢","اثنان وثلاثون"]'::jsonb, null, 10, true),
('trivia-general-12', 'trivia-general', 'عالم الفيزياء الإنجليزي اللي وضع قانون الجاذبية بعد سقوط التفاحة؟', 'نيوتن', '["نيوتن","إسحاق نيوتن","اسحاق نيوتن"]'::jsonb, 'وضع قوانين الحركة الثلاثة الشهيرة في الفيزياء الكلاسيكية.', 11, true),
('trivia-general-13', 'trivia-general', 'ما هو المعدن الوحيد اللي بيفضل في حالة سائلة في درجة حرارة الغرفة؟', 'الزئبق', '["الزئبق","زئبق"]'::jsonb, null, 12, true),
('trivia-general-14', 'trivia-general', 'أضخم حيوان يعيش على كوكب الأرض في التاريخ حتى يومنا هذا؟', 'الحوت الأزرق', '["الحوت الأزرق","حوت أزرق","الحوت الازرق"]'::jsonb, 'وزنه ممكن يوصل لأكثر من 150 طن ولسانه لوحده بوزن فيل!', 13, true),
('trivia-general-15', 'trivia-general', 'ما هي العملة الرسمية في المملكة المتحدة (بريطانيا)؟', 'الجنيه الإسترليني', '["الجنيه الإسترليني","الاسترليني","جنيه استرليني"]'::jsonb, null, 14, true),
('trivia-general-16', 'trivia-general', 'كم عدد ألوان الطيف في قوس قزح؟', '7', '["7","٧","سبعة"]'::jsonb, 'بتبدأ باللون الأحمر وتنتهي باللون البنفسجي.', 15, true),
('trivia-general-17', 'trivia-general', 'ما هي اللغة الرسمية في دولة البرازيل؟', 'البرتغالية', '["البرتغالية","برتغالي","اللغة البرتغالية"]'::jsonb, null, 16, true),
('trivia-general-18', 'trivia-general', 'أكثر غاز متواجد في الغلاف الجوي لكوكب الأرض؟', 'النيتروجين', '["النيتروجين","نيتروجين"]'::jsonb, 'بيشكل لوحده حوالي 78% من حجم الهواء الجوي.', 17, true),
('trivia-general-19', 'trivia-general', 'العضو المسؤول عن ضخ الدم في كل أنحاء جسم الإنسان؟', 'القلب', '["القلب","قلب"]'::jsonb, null, 18, true),
('trivia-general-20', 'trivia-general', 'كم دقيقة في اليوم الواحد الكامل (24 ساعة)؟', '1440', '["1440","١٤٤٠"]'::jsonb, 'احسبها: 24 ساعة مضروبة في 60 دقيقة.', 19, true),
('trivia-egypt-1', 'trivia-egypt', 'أكبر هرم في أهرامات الجيزة الثلاثة بناه الملك مين؟', 'خوفو', '["خوفو","الملك خوفو","هرم خوفو"]'::jsonb, 'الأثر الوحيد الباقي من عجائب الدنيا السبع القديمة.', 0, true),
('trivia-egypt-2', 'trivia-egypt', 'عاصمة جمهورية مصر العربية الحالية؟', 'القاهرة', '["القاهرة","قاهرة","مدينة القاهرة"]'::jsonb, 'تلقب بمدينة الألف مئذنة وأسسها جوهر الصقلي.', 1, true),
('trivia-egypt-3', 'trivia-egypt', 'الممر المائي العالمي في مصر اللي بيربط البحر الأحمر بالبحر المتوسط؟', 'قناة السويس', '["قناة السويس","السويس","القناة"]'::jsonb, 'افتتحت للملاحة البحرية رسمياً عام 1869.', 2, true),
('trivia-egypt-4', 'trivia-egypt', 'أطول نهر بيمر في مصر وبيمثل شريان الحياة الرئيسي لها؟', 'النيل', '["النيل","نهر النيل","نيل"]'::jsonb, null, 3, true),
('trivia-egypt-5', 'trivia-egypt', 'أعلى قمة جبلية في مصر كلها وتقع في جنوب سيناء؟', 'جبل كاترين', '["جبل كاترين","سانت كاترين","كاترين"]'::jsonb, 'ارتفاعه بيتعدى 2629 متراً فوق سطح البحر.', 4, true),
('trivia-egypt-6', 'trivia-egypt', 'الملك صاحب الهرم الثاني في الجيزة وتمثال أبو الهول؟', 'خفرع', '["خفرع","الملك خفرع","هرم خفرع"]'::jsonb, null, 5, true),
('trivia-egypt-7', 'trivia-egypt', 'الملك الفرعوني الشاب اللي تم اكتشاف مقبرته كاملة بكنوزها سنة 1922؟', 'توت عنخ آمون', '["توت عنخ آمون","توت عنخ امون","توت"]'::jsonb, 'اكتشف المقبرة في وادي الملوك عالم الآثار البريطاني هوارد كارتر.', 6, true),
('trivia-egypt-8', 'trivia-egypt', 'ثاني أكبر مدينة مصرية وتلقب بـ «عروس البحر الأبيض المتوسط»؟', 'الإسكندرية', '["الإسكندرية","اسكندرية","الاسكندرية"]'::jsonb, null, 7, true),
('trivia-egypt-9', 'trivia-egypt', 'المحافظة المصرية الجنوبية التي تضم معبدي أبو سمبل والسد العالي؟', 'أسوان', '["أسوان","اسوان","محافظة أسوان"]'::jsonb, 'تعتبر مشتى سياحي عالمي وجوهرة بلاد النوبة.', 8, true),
('trivia-egypt-10', 'trivia-egypt', 'المشروع الهندسي الضخم في أسوان اللي افتتح سنة 1971 لحماية مصر من الفيضان؟', 'السد العالي', '["السد العالي","سد أسوان","السد العالى"]'::jsonb, null, 9, true),
('trivia-egypt-11', 'trivia-egypt', 'الأكلة الشعبية المصرية الشهيرة المكونة من مكرونة ورز وعدس وصلصة وبصل محمر؟', 'الكشري', '["الكشري","كشري","كشرى"]'::jsonb, 'طبق الشارع المصري الأشهر وله مطاعم متخصصة في كل محافظات مصر.', 10, true),
('trivia-egypt-12', 'trivia-egypt', 'الاسم القديم لمدينة الأقصر عاصمة مصر في عصر الدولة الحديثة؟', 'طيبة', '["طيبة","مدينه طيبه"]'::jsonb, 'كانت تسمى أيضاً بمدينة المائة باب لكثرة صروحها.', 11, true),
('trivia-egypt-13', 'trivia-egypt', 'القلعة التاريخية المشرفة على القاهرة والتي بناها القائد الأيوبي صلاح الدين؟', 'قلعة صلاح الدين', '["قلعة صلاح الدين","القلعة","قلعة الجبل"]'::jsonb, 'موجود جواها جامع محمد علي الشهير بالمرمر وقصر الجوهرة.', 12, true),
('trivia-egypt-14', 'trivia-egypt', 'أقدم جامع وجامعة إسلامية مستمرة في العالم ومقرها القاهرة؟', 'الأزهر', '["الأزهر","جامع الأزهر","جامعة الأزهر"]'::jsonb, null, 13, true),
('trivia-egypt-15', 'trivia-egypt', 'سوق وبازار تاريخي شهير في حي الحسين بالقاهرة يرجع لعصر المماليك؟', 'خان الخليلي', '["خان الخليلي","الخان","خان الخليلى"]'::jsonb, 'أسسه الأمير جهاركس الخليلي سنة 1382م.', 14, true),
('trivia-egypt-16', 'trivia-egypt', 'برج سياحي على شكل زهرة اللوتس المصرية ويقع في جزيرة الزمالك؟', 'برج القاهرة', '["برج القاهرة","البرج","برج الجزيرة"]'::jsonb, null, 15, true),
('trivia-egypt-17', 'trivia-egypt', 'أكبر بحيرة صناعية عذبة في مصر تكونت خلف السد العالي؟', 'بحيرة ناصر', '["بحيرة ناصر","ناصر"]'::jsonb, 'تمتد لمسافة تزيد عن 500 كم داخل حدود مصر والسودان.', 16, true),
('trivia-egypt-18', 'trivia-egypt', 'حلوى مصرية ساخنة مخبوزة بالرقاق والمكسرات واللبن سميت على اسم زوجة أيبك؟', 'أم علي', '["أم علي","ام علي","ام على"]'::jsonb, null, 17, true),
('trivia-egypt-19', 'trivia-egypt', 'المدينة الساحلية المصرية الباسلة الواقعة عند المدخل الشمالي لقناة السويس؟', 'بورسعيد', '["بورسعيد","بور سعيد","مدينة بورسعيد"]'::jsonb, 'تأسست عام 1859 مع بدء أعمال حفر قناة السويس.', 18, true),
('trivia-egypt-20', 'trivia-egypt', 'الأديب المصري العالمي الحائز على جائزة نوبل في الأدب عام 1988؟', 'نجيب محفوظ', '["نجيب محفوظ","محفوظ","اديب نوبل نجيب محفوظ"]'::jsonb, 'صاحب الثلاثية الشهيرة: بين القصرين، قصر الشوق، والسكرية.', 19, true),
('trivia-football-1', 'trivia-football', 'أكثر منتخب توج بلقب كأس العالم عبر التاريخ؟', 'البرازيل', '["البرازيل","برازيل","منتخب البرازيل"]'::jsonb, 'فازت باللقب 5 مرات أعوام: 1958، 1962، 1970، 1994، و2002.', 0, true),
('trivia-football-2', 'trivia-football', 'كم دقيقة مدة مباراة كرة القدم العادية في الشوطين دون الوقت الضائع؟', '90', '["90","٩٠","تسعين"]'::jsonb, 'مقسمة على شوطين كل شوط مدته 45 دقيقة.', 1, true),
('trivia-football-3', 'trivia-football', 'النادي الأكثر تتويجاً بلقب دوري أبطال أفريقيا عبر التاريخ؟', 'الأهلي', '["الأهلي","الاهلي","النادي الأهلي"]'::jsonb, 'نادي القرن الأفريقي وصاحب الرقم القياسي بفارق كبير عن أقرب منافسيه.', 2, true),
('trivia-football-4', 'trivia-football', 'النادي الأكثر تتويجاً بلقب دوري أبطال أوروبا عبر التاريخ؟', 'ريال مدريد', '["ريال مدريد","الريال","مدريد"]'::jsonb, null, 3, true),
('trivia-football-5', 'trivia-football', 'كم عدد لاعبي الفريق الواحد داخل الملعب في بداية مباراة كرة القدم الرسمية؟', '11', '["11","١١","أحد عشر"]'::jsonb, '10 لاعبين في الميدان بالإضافة إلى حارس المرمى.', 4, true),
('trivia-football-6', 'trivia-football', 'الأسطورة الأرجنتيني صاحب الهدف الشهير بـ «يد الله» في شباك إنجلترا بمونديال 1986؟', 'مارادونا', '["مارادونا","دييجو مارادونا","دييغو مارادونا"]'::jsonb, null, 5, true),
('trivia-football-7', 'trivia-football', 'أكثر منتخب توج بلقب بطولة كأس أمم أفريقيا للكبار؟', 'مصر', '["مصر","منتخب مصر","الفراعنة"]'::jsonb, 'حققت مصر اللقب 7 مرات، منها إنجاز ثلاثية متتالية أعوام 2006 و2008 و2010.', 6, true),
('trivia-football-8', 'trivia-football', 'الأسطورة البرازيلي الملقب بـ «الجوهرة السوداء» وفاز بكأس العالم 3 مرات كلاعب؟', 'بيليه', '["بيليه","بيلية"]'::jsonb, 'اللاعب الوحيد في تاريخ كرة القدم الذي رفع كأس العالم ثلاث مرات.', 7, true),
('trivia-football-9', 'trivia-football', 'الهداف التاريخي لبطولات كأس العالم برصيد 16 هدفاً؟', 'كلوزه', '["كلوزه","ميروسلاف كلوزه","ميروسلاف كلوزة"]'::jsonb, null, 8, true),
('trivia-football-10', 'trivia-football', 'الدولة التي استضافت أول بطولة لكأس العالم في التاريخ عام 1930 وفازت باللقب؟', 'الأوروجواي', '["الأوروجواي","أوروجواي","اوروجواي"]'::jsonb, 'أقيمت جميع مباريات البطولة في العاصمة مونتيفيديو.', 9, true),
('trivia-football-11', 'trivia-football', 'كم مدة الشوط الإضافي الواحد في مباريات خروج المغلوب؟', '15', '["15","١٥","خمسة عشر"]'::jsonb, 'يتم لعب شوطين إضافيين مدة كل شوط 15 دقيقة بإجمالي 30 دقيقة.', 10, true),
('trivia-football-12', 'trivia-football', 'حارس المرمى التاريخي لمنتخب مصر الملقب بـ «السد العالي»؟', 'عصام الحضري', '["عصام الحضري","الحضري","عصام الحضرى"]'::jsonb, null, 11, true),
('trivia-football-13', 'trivia-football', 'ما لون البطاقة التي يرفعها الحكم لطرد اللاعب نهائياً من أرض الملعب؟', 'أحمر', '["أحمر","احمر","الكارت الأحمر"]'::jsonb, 'بدأ تطبيق نظام الكروت الصفراء والحمراء في مونديال 1970 بالمكسيك.', 12, true),
('trivia-football-14', 'trivia-football', 'كم ياردة تبعد نقطة ضربة الجزاء القانونية عن خط المرمى؟', '12', '["12","١٢","12 ياردة"]'::jsonb, 'تساوي تقريباً 11 متراً (10.97 متر).', 13, true),
('trivia-football-15', 'trivia-football', 'المنتخب الفائز بلقب كأس العالم 2022 في قطر؟', 'الأرجنتين', '["الأرجنتين","الارجنتين","أرجنتين"]'::jsonb, null, 14, true),
('trivia-football-16', 'trivia-football', 'نجم الكرة المصرية الملقب بـ «فخر العرب» وهداف نادي ليفربول التاريخي بالبريميرليج؟', 'محمد صلاح', '["محمد صلاح","صلاح","مو صلاح"]'::jsonb, 'توج بالحذاء الذهبي للدوري الإنجليزي الممتاز عدة مرات.', 15, true),
('trivia-football-17', 'trivia-football', 'الملعب التاريخي الشهير في العاصمة البريطانية لندن الملقب بـ «معبد كرة القدم»؟', 'ويمبلي', '["ويمبلي","ويمبلى","استاد ويمبلي"]'::jsonb, null, 16, true),
('trivia-football-18', 'trivia-football', 'كم عدد التبديلات الأساسية المسموح بها لكل فريق في مباريات كرة القدم حالياً في الوقت الأصلي؟', '5', '["5","٥","خمسة"]'::jsonb, 'أُقرت بشكل دائم بعدما بدأت كقاعدة مؤقتة وقت جائحة كورونا.', 17, true),
('trivia-football-19', 'trivia-football', 'النادي الإيطالي العريق الملقب بـ «السيدة العجوز»؟', 'يوفنتوس', '["يوفنتوس","اليوفي","اليوفنتوس"]'::jsonb, null, 18, true),
('trivia-football-20', 'trivia-football', 'الجائزة الفردية السنوية الأرفع عالمياً للاعبي كرة القدم التي تقدمها مجلة «فرانس فوتبول»؟', 'الكرة الذهبية', '["الكرة الذهبية","بالون دور","البالون دور"]'::jsonb, 'انطلقت لأول مرة سنة 1956 وكان أول فائز بها الإنجليزي ستانلي ماثيوز.', 19, true),
('trivia-movies-1', 'trivia-movies', 'نجم الكوميديا المصري الملقب بـ «الزعيم» وصاحب مسرحية «الواد سيد الشغال»؟', 'عادل إمام', '["عادل إمام","عادل امام","الزعيم"]'::jsonb, 'تربع على قمة شباك التذاكر والسينما المصرية لأكثر من أربعة عقود.', 0, true),
('trivia-movies-2', 'trivia-movies', 'النجم المصري العالمي الذي رشح للأوسكار عن دوره في فيلم «لورنس العرب»؟', 'عمر الشريف', '["عمر الشريف","عمر الشريف"]'::jsonb, 'تألق في هوليوود أيضاً ببطولة فيلم دكتور زيفاجو.', 1, true),
('trivia-movies-3', 'trivia-movies', 'نجمة السينما المصرية الملقبة بـ «سيدة الشاشة العربية» وبطلة «دعاء الكروان»؟', 'فاتن حمامة', '["فاتن حمامة","فاتن حمامه"]'::jsonb, null, 2, true),
('trivia-movies-4', 'trivia-movies', 'المخرج المصري العالمي صاحب فيلم «باب الحديد» و«المصير» و«إسكندرية ليه»؟', 'يوسف شاهين', '["يوسف شاهين","شاهين","جو"]'::jsonb, 'نال جائزة اليوبيل الذهبي لمهرجان كان السينمائي الدولي عام 1997.', 3, true),
('trivia-movies-5', 'trivia-movies', 'الفيلم الملحمي الفائز بـ 11 جائزة أوسكار عن غرق أشهر سفينة ركاب عام 1912؟', 'تيتانيك', '["تيتانيك","تايتانيك","Titanic"]'::jsonb, null, 4, true),
('trivia-movies-6', 'trivia-movies', 'نجم الكوميديا الراحل الملقب بـ «أبو ضحكة جنان» وقدم سلسلة أفلام باسمه في الخمسينات؟', 'إسماعيل ياسين', '["إسماعيل ياسين","اسماعيل ياسين","اسماعيل يس"]'::jsonb, 'شكل ثنائياً أسطورياً مع الكاتب أبو السعود الإبياري والمخرج فطين عبد الوهاب.', 5, true),
('trivia-movies-7', 'trivia-movies', 'الفنان الملقب بـ «الساحر» وبطل مسلسل الجاسوسية الشهير «رأفت الهجان»؟', 'محمود عبد العزيز', '["محمود عبد العزيز","محمود عبدالعزيز","الساحر"]'::jsonb, null, 6, true),
('trivia-movies-8', 'trivia-movies', 'الملحمة التلفزيونية المصرية المكونة من خمسة أجزاء كتبها أسامة أنور عكاشة عن حي سكني قاهري؟', 'ليالي الحلمية', '["ليالي الحلمية","ليالى الحلمية"]'::jsonb, 'الصراع التاريخي الشهير بين الباشا سليم البدري والعمدة سليمان غانم.', 7, true),
('trivia-movies-9', 'trivia-movies', 'أشهر شخصية كرتونية في العالم ابتكرها والت ديزني سنة 1928؟', 'ميكي ماوس', '["ميكي ماوس","ميكي","ميكى ماوس"]'::jsonb, null, 8, true),
('trivia-movies-10', 'trivia-movies', 'العبقري الراحل الملقب بـ «النمر الأسود» وجسد شخصيات عبد الناصر والسادات وطه حسين؟', 'أحمد زكي', '["أحمد زكي","احمد زكي","احمد زكى"]'::jsonb, 'تخرج من معهد الفنون المسرحية عام 1973 وكان الأول على دفعته.', 9, true),
('trivia-movies-11', 'trivia-movies', 'ثلاثية أفلام العصابات الشهيرة من إخراج فرانسيس فورد كوبولا وبطولة مارلون براندو؟', 'العراب', '["العراب","ذا جود فاذر","The Godfather"]'::jsonb, null, 10, true),
('trivia-movies-12', 'trivia-movies', 'الفنان الكوميدي الذي اشتهر بشخصية «اللمبي» في أفلام بداية الألفينات؟', 'محمد سعد', '["محمد سعد","اللمبي"]'::jsonb, 'حقق فيلم اللمبي سنة 2002 إيرادات قياسية غير مسبوقة وقتها.', 11, true),
('trivia-movies-13', 'trivia-movies', 'العميل السري البريطاني الشهير في عالم السينما والروايات المعروف برمز 007؟', 'جيمس بوند', '["جيمس بوند","بوند"]'::jsonb, null, 12, true),
('trivia-movies-14', 'trivia-movies', 'المسلسل الكوميدي الناجح لأحمد مكي الذي تدور أحداثه في قرية المزاريطة بالصعيد؟', 'الكبير أوي', '["الكبير أوي","الكبير","الكبير اوى"]'::jsonb, 'جسد فيه شخصيات الإخوة الثلاثة: الكبير، جوني، وحزلقوم.', 13, true),
('trivia-movies-15', 'trivia-movies', 'الفنان القدير الملقب بـ «عمدة الدراما المصرية» وقدم دور العمدة سليمان غانم؟', 'صلاح السعدني', '["صلاح السعدني","صلاح السعدنى"]'::jsonb, null, 14, true),
('trivia-movies-16', 'trivia-movies', 'سلسلة أفلام الفانتازيا الأسطورية لبيتر جاكسون عن رحلة فرودو لتدمير الخاتم؟', 'سيد الخواتم', '["سيد الخواتم","لورد اوف ذا رينجز","The Lord of the Rings"]'::jsonb, 'الجزء الثالث «عودة الملك» حصد 11 جائزة أوسكار بمفرده.', 15, true),
('trivia-movies-17', 'trivia-movies', 'الفيلم الكلاسيكي بطولة شادية وعبد الحليم حافظ المأخوذ عن رواية لنجيب محفوظ؟', 'زقاق المدق', '["زقاق المدق","زقاق المدق"]'::jsonb, null, 16, true),
('trivia-movies-18', 'trivia-movies', 'فيلم رسوم متحركة من إنتاج ديزني عام 1994 يحكي قصة الشبل «سيمبا» ومملكة الحيوانات؟', 'الأسد الملك', '["الأسد الملك","الاسد الملك","The Lion King"]'::jsonb, 'دُبلج باللهجة المصرية وشارك فيه عبد الرحمن أبو زهرة ومحمد هنيدي.', 17, true),
('trivia-movies-19', 'trivia-movies', 'المخرج الكبير رائد الواقعية في السينما المصرية وصاحب فيلم «الكيت كات» لمحمود عبد العزيز؟', 'داود عبد السيد', '["داود عبد السيد","داوود عبد السيد","داود عبدالسيد"]'::jsonb, null, 18, true),
('trivia-movies-20', 'trivia-movies', 'الممثل الأمريكي الشهير بدور «آيرون مان» (توني ستارك) في عالم مارفل السينمائي؟', 'روبرت داوني جونيور', '["روبرت داوني جونيور","روبرت داوني","Robert Downey Jr"]'::jsonb, 'دشن انطلاقة عالم مارفل السينمائي بفيلم Iron Man عام 2008.', 19, true)
on conflict (id) do update set pack_id=excluded.pack_id, question=excluded.question, answer=excluded.answer, accepted=excluded.accepted, hint=excluded.hint, sort=excluded.sort, published=excluded.published;
