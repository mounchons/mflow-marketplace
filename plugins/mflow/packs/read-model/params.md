# read-model: ค่าเริ่มต้น

ค่าเหล่านี้อยู่ในโค้ดหรือ config ตอน deploy ไม่อยู่บนหน้าตั้งค่าระบบ เพราะเปลี่ยนแล้วกระทบสายข้อมูลทั้งเส้น ค่าที่เอกสารลูกค้ากำหนดใช้แทนค่าเริ่มต้น

| ค่า | key | เริ่มต้น | ช่วง | หมายเหตุ |
|---|---|---|---|---|
| ตัวส่งต่อดู outbox ทุก (มิลลิวินาที) | `read-model.relay_poll_ms` | 500 | 100–10000 | เมื่อ outbox ว่าง เมื่อมีแถวอ่านชุดต่อไปทันที |
| แถวต่อชุดของตัวส่งต่อ | `read-model.relay_batch` | 100 | 10–1000 | (RM-D04) |
| เก็บแถว outbox ที่ส่งแล้ว (วัน) | `read-model.outbox_retention_days` | 7 | 1–90 | นับจาก `sent_at` |
| รอก่อนลองใหม่ของ consumer (วินาที) | `read-model.retry_delays_seconds` | 5, 30, 120 | ไม่เกิน 5 ค่า ค่าละ 1–3600 | ครบแล้วไป dead-letter queue (RM-D06) |
| ข้อความที่ consumer รับค้างได้ (prefetch) | `read-model.prefetch` | 50 | 1–500 | ต่อ consumer |
| ความล่าช้าที่ยอมได้ (วินาที) | `read-model.max_lag_seconds` | 10 | 1–600 | เกินแล้วเตือนบนจองาน (RM-D11, RM-D12) |
| รอบงานเทียบกับฐานข้อมูล | `read-model.reconcile_cron` | `0 2 * * *` | cron 5 ช่อง | เขตเวลาของระบบ (RM-D09) |
| แถวต่อชุดของงานสร้างใหม่ | `read-model.rebuild_batch` | 1000 | 100–10000 | (RM-D09) |
| ขนาดหน้าสูงสุดเมื่ออ่าน read model | `read-model.page_size_max` | 100 | 10–500 | |
| ขนาดหน้าเมื่ออ่านฐานข้อมูลแทน | `read-model.fallback_page_size` | 20 | 10–100 | เมื่อ Redis ล่ม (RM-D10) |
