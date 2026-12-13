insert into tracks (slug, name, icon, color, description, sort_order) values
  ('knowledge',    'ความรู้',      '📚', '#3b82f6', 'หนังสือ คอร์ส และทุกอย่างที่ได้เรียนรู้', 1),
  ('job',          'การงาน',      '💼', '#f59e0b', 'โปรเจกต์ ผลงาน และการเติบโตในอาชีพ', 2),
  ('relationship', 'ความสัมพันธ์', '💞', '#ec4899', 'แฟน ครอบครัว และเพื่อน', 3),
  ('health',       'สุขภาพ',      '💪', '#22c55e', 'ออกกำลังกายและดูแลร่างกาย', 4),
  ('creative',     'สร้างสรรค์',   '🎨', '#a855f7', 'เขียน วาด ดนตรี และงานสร้างสรรค์', 5),
  ('explorer',     'นักสำรวจ',    '🧭', '#06b6d4', 'ท่องเที่ยวและการได้ไปที่ใหม่ ๆ', 6)
on conflict (slug) do nothing;

insert into tracks (slug, name, icon, color, parent_id, sort_order)
select c.slug, c.name, c.icon, c.color, p.id, c.sort_order
from (values
  ('partner',     'แฟน',         '❤️',  '#e11d48', 'relationship', 1),
  ('family',      'ครอบครัว',     '👨‍👩‍👦', '#f472b6', 'relationship', 2),
  ('friends',     'เพื่อน',       '🤝', '#fb7185', 'relationship', 3),
  ('strength',    'Strength',    '🏋️', '#16a34a', 'health', 1),
  ('endurance',   'Endurance',   '🏃', '#4ade80', 'health', 2),
  ('flexibility', 'Flexibility', '🧘', '#86efac', 'health', 3)
) as c (slug, name, icon, color, parent, sort_order)
join tracks p on p.slug = c.parent
on conflict (slug) do nothing;

insert into activity_types (slug, name, icon, default_xp, unit, xp_per_unit, pr_bonus, uses_places, first_visit_xp, revisit_xp, fields, default_tracks, repeatable, sort_order) values
  ('book',           'อ่านหนังสือจบ',        '📖', 50,  'หน้า',    0.1, 0,  false, 0,  0,  '[{"key":"author","label":"ผู้เขียน","type":"text"}]', '{"knowledge":100}', false, 1),
  ('course',         'คอร์ส / ใบรับรอง',     '🎓', 80,  'ชั่วโมง', 5,   0,  false, 0,  0,  '[{"key":"provider","label":"ผู้สอน / แพลตฟอร์ม","type":"text"},{"key":"url","label":"ลิงก์","type":"url"}]', '{"knowledge":60,"job":40}', false, 2),
  ('project',        'โปรเจกต์',            '🛠️', 100, null,      0,   0,  false, 0,  0,  '[{"key":"url","label":"ลิงก์","type":"url"},{"key":"stack","label":"เทคโนโลยี","type":"text"}]', '{"job":60,"creative":40}', false, 3),
  ('milestone',      'ผลงาน / เลื่อนขั้น',    '🏆', 150, null,      0,   0,  false, 0,  0,  '[]', '{"job":100}', false, 4),
  ('talk',           'พูด / สอน / แชร์',     '🎤', 120, null,      0,   0,  false, 0,  0,  '[{"key":"event","label":"งาน","type":"text"}]', '{"job":50,"knowledge":20,"creative":30}', false, 5),
  ('drive-partner',  'ส่งแฟนไปทำงาน',       '🚗', 5,   null,      0,   0,  false, 0,  0,  '[]', '{"partner":100}', true, 10),
  ('date',           'เดท / โมเมนต์พิเศษ',   '🌹', 40,  null,      0,   0,  false, 0,  0,  '[]', '{"partner":100}', false, 11),
  ('family-time',    'เวลากับครอบครัว',      '🏡', 20,  null,      0,   0,  false, 0,  0,  '[]', '{"family":100}', true, 12),
  ('friends-meetup', 'เจอเพื่อน',            '🍻', 15,  null,      0,   0,  false, 0,  0,  '[]', '{"friends":100}', true, 13),
  ('run',            'วิ่ง',                 '🏃', 0,   'km',      10,  50, false, 0,  0,  '[{"key":"time","label":"เวลา","type":"text"}]', '{"endurance":100}', true, 20),
  ('ride',           'ปั่นจักรยาน',          '🚴', 0,   'km',      4,   50, false, 0,  0,  '[]', '{"endurance":100}', true, 21),
  ('swim',           'ว่ายน้ำ',              '🏊', 0,   'km',      25,  50, false, 0,  0,  '[]', '{"endurance":100}', true, 22),
  ('gym',            'เวทเทรนนิ่ง',          '🏋️', 30,  null,      0,   50, false, 0,  0,  '[{"key":"lifts","label":"ท่า / น้ำหนัก","type":"textarea"}]', '{"strength":100}', true, 23),
  ('yoga',           'โยคะ / ยืดเหยียด',      '🧘', 0,   'นาที',    0.5, 0,  false, 0,  0,  '[]', '{"flexibility":100}', true, 24),
  ('trip',           'ทริป',                '🧳', 20,  null,      0,   0,  true,  60, 10, '[]', '{"explorer":100}', false, 30),
  ('create',         'สร้างงาน',             '🎨', 40,  null,      0,   0,  false, 0,  0,  '[{"key":"url","label":"ลิงก์","type":"url"}]', '{"creative":100}', false, 40)
on conflict (slug) do nothing;

insert into achievements (slug, name, icon, description, rule, sort_order) values
  ('first-step',      'ก้าวแรก',              '🌱', 'บันทึกรายการแรก',                     '{"kind":"count","min":1}', 1),
  ('level-5',         'Lv.5',                 '⭐', 'Level รวมถึง 5',                       '{"kind":"level","min":5}', 2),
  ('level-10',        'Lv.10',                '🌟', 'Level รวมถึง 10',                      '{"kind":"level","min":10}', 3),
  ('level-20',        'Lv.20',                '💫', 'Level รวมถึง 20',                      '{"kind":"level","min":20}', 4),
  ('polymath',        'รอบด้าน',              '🧠', 'ทุกสายถึง Lv.5',                       '{"kind":"all_tracks_level","min":5}', 5),
  ('bookworm-10',     'หนอนหนังสือ',           '📚', 'อ่านหนังสือจบ 10 เล่ม',                 '{"kind":"count","types":["book"],"min":10}', 10),
  ('bookworm-50',     'ห้องสมุดเดินได้',        '🏛️', 'อ่านหนังสือจบ 50 เล่ม',                 '{"kind":"count","types":["book"],"min":50}', 11),
  ('pages-10000',     'หมื่นหน้า',             '📜', 'อ่านรวม 10,000 หน้า',                  '{"kind":"sum","types":["book"],"min":10000}', 12),
  ('learner',         'นักเรียนตลอดชีพ',        '🎓', 'จบคอร์ส 5 คอร์ส',                       '{"kind":"count","types":["course"],"min":5}', 13),
  ('builder',         'นักสร้าง',              '🛠️', 'ทำโปรเจกต์ 5 ชิ้น',                      '{"kind":"count","types":["project"],"min":5}', 20),
  ('speaker',         'ขึ้นเวที',              '🎤', 'พูด / สอนครั้งแรก',                      '{"kind":"count","types":["talk"],"min":1}', 21),
  ('personal-driver', 'Personal Driver',      '🚗', 'ส่งแฟนไปทำงาน 30 วันติด',               '{"kind":"streak","types":["drive-partner"],"period":"day","min":30}', 30),
  ('endorsed-10',     'แฟนรับรอง',             '💝', 'แฟนกดรับรอง 10 ครั้ง',                   '{"kind":"endorsed","min":10}', 31),
  ('family-first',    'ครอบครัวมาก่อน',         '🏡', 'ใช้เวลากับครอบครัว 4 สัปดาห์ติด',          '{"kind":"streak","types":["family-time"],"period":"week","min":4}', 32),
  ('run-100',         '100 km Club',          '🏃', 'วิ่งสะสม 100 km',                       '{"kind":"sum","types":["run"],"min":100}', 40),
  ('run-1000',        '1,000 km Club',        '🏅', 'วิ่งสะสม 1,000 km',                     '{"kind":"sum","types":["run"],"min":1000}', 41),
  ('weekly-warrior',  'ไฟไม่มอด',              '🔥', 'ออกกำลังกาย 4 สัปดาห์ติด',               '{"kind":"streak","types":["run","ride","swim","gym","yoga"],"period":"week","min":4}', 42),
  ('iron-habit',      'วินัยเหล็ก',             '⛓️', 'ออกกำลังกาย 12 สัปดาห์ติด',              '{"kind":"streak","types":["run","ride","swim","gym","yoga"],"period":"week","min":12}', 43),
  ('first-pr',        'ทำลายสถิติ',             '🏆', 'ทำ Personal Record ครั้งแรก',            '{"kind":"pr","min":1}', 44),
  ('first-trip',      'ออกเดินทาง',            '🧳', 'ทริปแรก',                               '{"kind":"count","types":["trip"],"min":1}', 50),
  ('north-all',       'เหนือครบ',              '🏔️', 'ไปครบทุกจังหวัดภาคเหนือ',                '{"kind":"places","place_kind":"province","region":"north"}', 51),
  ('northeast-all',   'อีสานครบ',              '🌾', 'ไปครบทุกจังหวัดภาคอีสาน',                 '{"kind":"places","place_kind":"province","region":"northeast"}', 52),
  ('south-all',       'ใต้ครบ',                '🌴', 'ไปครบทุกจังหวัดภาคใต้',                   '{"kind":"places","place_kind":"province","region":"south"}', 53),
  ('east-all',        'ตะวันออกครบ',           '🌅', 'ไปครบทุกจังหวัดภาคตะวันออก',               '{"kind":"places","place_kind":"province","region":"east"}', 54),
  ('west-all',        'ตะวันตกครบ',            '⛰️', 'ไปครบทุกจังหวัดภาคตะวันตก',                '{"kind":"places","place_kind":"province","region":"west"}', 55),
  ('central-all',     'ภาคกลางครบ',            '🏯', 'ไปครบทุกจังหวัดภาคกลาง',                  '{"kind":"places","place_kind":"province","region":"central"}', 56),
  ('andaman',         'อันดามันครบ',            '🏝️', 'ระนอง พังงา ภูเก็ต กระบี่ ตรัง สตูล',          '{"kind":"places","codes":["TH-85","TH-82","TH-83","TH-81","TH-92","TH-91"]}', 57),
  ('thailand-half',   'ครึ่งประเทศ',            '🗺️', 'ไปแล้ว 39 จังหวัด',                      '{"kind":"places","place_kind":"province","min":39}', 58),
  ('thailand-77',     'Thailand 77 Complete', '🎯', 'ไปครบ 77 จังหวัด',                      '{"kind":"places","place_kind":"province"}', 59),
  ('abroad',          'บินไกล',                '✈️', 'ไปต่างประเทศครั้งแรก',                    '{"kind":"places","place_kind":"country","exclude":["TH"],"min":1}', 60),
  ('country-10',      '10 ประเทศ',             '🌍', 'ไปแล้ว 10 ประเทศ',                       '{"kind":"places","place_kind":"country","exclude":["TH"],"min":10}', 61),
  ('asean-10',        'ASEAN 10',             '🌏', 'ไปครบ 10 ประเทศอาเซียน',                  '{"kind":"places","codes":["TH","MY","SG","ID","PH","VN","LA","KH","MM","BN"]}', 62),
  ('maker',           'มือสร้างสรรค์',           '🎨', 'สร้างงาน 10 ชิ้น',                        '{"kind":"count","types":["create"],"min":10}', 70)
on conflict (slug) do nothing;

insert into xp_curves (base, growth, effective_from, note)
select 50, 'triangular', '1900-01-01', 'กติกาเริ่มต้น'
where not exists (select 1 from xp_curves);
