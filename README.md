# My Level

เว็บ Level ของชีวิต ทุกอย่างที่เรียนรู้หรือได้ทำจะให้ XP เข้า "สาย" ต่าง ๆ แล้วทำให้ Level ขึ้น สายเริ่มต้นมี ความรู้ การงาน ความสัมพันธ์ สุขภาพ สร้างสรรค์ และนักสำรวจ และย้อนดูได้ทุก Level ว่าผ่านอะไรมาบ้าง

Stack เดียวกับ wedding table คือ Next.js 15 บน Vercel และ Supabase Postgres

ทั้งเว็บเปิดได้เฉพาะเจ้าของ หน้าแรกเป็นหน้า login ด้วย PIN ตัวเลข ถ้าติ๊ก "จำการเข้าสู่ระบบ" เครื่องนั้นจะอยู่ในระบบ 180 วันนับจากครั้งล่าสุดที่เปิด ถ้าไม่ติ๊กจะหลุดเมื่อปิดเบราว์เซอร์หรือครบ 12 ชั่วโมง ฐานข้อมูลเองก็ไม่ให้อ่านอะไรถ้าไม่มี session (migration `006_owner_only.sql`) และจำกัดการเดา PIN ไว้ที่ 5 ครั้งต่อ 15 นาทีต่อ IP และ 20 ครั้งต่อชั่วโมงรวมทุก IP

## เริ่มใช้งาน

1. สร้าง Supabase project ใหม่
2. `cp .env.example .env.local` แล้วใส่ค่าต่อไปนี้
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: ดูได้ใน Project Settings → API
   - `DATABASE_URL`: connection string (Session pooler)
   - `EDIT_PIN`: ตัวเลข 4-12 หลัก
3. `npm install`
4. `npm run db:migrate` เพื่อสร้างตาราง สาย ประเภทกิจกรรม badge 77 จังหวัด และประเทศ
5. `npm run db:set-pin`
6. `npm run db:verify` เพื่อตรวจ RLS
7. `npm run dev`

## Deploy บน Vercel

Import repo นี้แล้วตั้ง Environment Variables ดังนี้

| ตัวแปร | ใช้ทำอะไร |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | หน้าเว็บ |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | หน้าเว็บ |
| `EDIT_PIN` | ให้ MCP server (Claude Duet) เข้าโหมดแก้ไขได้ อยู่ฝั่ง server เท่านั้น |
| `MCP_SECRET` | สุ่มอย่างน้อย 24 ตัวอักษร ใช้เป็นส่วนหนึ่งของ URL ของ connector |
| `SITE_URL` | (ไม่บังคับ) URL ของเว็บ ใช้ในลิงก์ที่ส่งกลับให้ Claude |

ห้ามใส่ `DATABASE_URL` ใน Vercel เพราะใช้แค่ตอนรัน migration ในเครื่อง

## ใช้กับ Claude Duet

เว็บมี remote MCP server อยู่ที่ `https://<โดเมน>/api/mcp/<MCP_SECRET>` วิธีเชื่อมคือเพิ่ม URL นี้เป็น custom connector ใน Claude (Settings → Connectors) แล้ว Claude Duet จะใช้ connector นี้ได้เลย เพราะ Duet ใช้ connector ชุดเดียวกับบัญชี Claude

| Tool | ทำอะไร |
| --- | --- |
| `get_status` | Level, XP, streak, รายการล่าสุด และ `nudges` เช่น streak ที่จะขาดถ้าวันนี้ไม่บันทึก หรือ badge ที่ใกล้ได้ |
| `log_activity` | บันทึกกิจกรรม ใช้สูตร XP เดียวกับหน้าเว็บ แล้วตอบกลับว่า Level ไหนขึ้นและได้ badge อะไร |
| `explain_level` | ตอบว่า Level นี้มาจากรายการไหนบ้าง และรายการไหนพาข้าม |
| `search_entries`, `list_activity_types`, `find_places` | ค้นหารายการ ดูประเภทกิจกรรม และหาสถานที่ |
| `add_activity_type` | เพิ่มประเภทกิจกรรมใหม่ (เพิ่มได้อย่างเดียว ไม่แก้ของเดิม) |

ทุกอย่างที่ Duet บันทึกจะขึ้นในประวัติการแก้ไขว่า `claude-duet` เป็นคนทำ ถ้าต้องการตัดสิทธิ์ ให้เปลี่ยน `MCP_SECRET` หรือรัน `npm run db:set-pin`

## เพิ่มสายใหม่โดยไม่กระทบข้อมูลเดิม

- สาย สายย่อย ประเภทกิจกรรม และ badge เป็นแถวใน DB เพิ่มจากหน้า ⚙️ จัดการ ได้เลย ไม่ต้อง deploy
- Level ไม่ได้เก็บใน DB แต่คำนวณสดจาก log ส่วน XP ของแต่ละรายการถูกเก็บไว้ตามตอนบันทึก ถ้าเปลี่ยนเรต XP ประวัติเดิมจึงไม่เปลี่ยน
- กติกา Level (`xp_curves`) และประวัติการแก้ไข (`change_log`) เพิ่มได้อย่างเดียว แก้หรือลบไม่ได้
- การลบรายการเป็น soft delete กู้คืนได้จากถังขยะ
- การแก้ schema ต้องทำเป็นไฟล์ migration ใหม่ที่เพิ่มอย่างเดียว ไม่มีการ drop

## ทดสอบ

`npm test` รัน migration จริงบน Postgres แบบ in-process (PGlite) แล้วทดสอบสิ่งต่อไปนี้

- RLS และ PIN: คนที่ไม่ได้ login อ่านอะไรไม่ได้ (`tests/auth.test.ts`)
- remember me, การหมดอายุของ session และการจำกัดการเดา PIN
- ปฏิทินกิจกรรม สรุปสัปดาห์ และบันทึกด่วน (`tests/insights.test.ts`)
- การเพิ่มสายใหม่ว่าไม่ทำให้ Level เดิมเปลี่ยน
- logic ของ trace และ badge
- MCP tools ทุกตัว

## ที่มาของข้อมูลแผนที่

- ขอบเขตจังหวัด: [geoBoundaries](https://www.geoboundaries.org/) (CC BY 4.0) ลดรายละเอียดด้วย `scripts/gen-thai-map.mjs`
- ขอบเขตประเทศ: Natural Earth ผ่าน `world-atlas`
