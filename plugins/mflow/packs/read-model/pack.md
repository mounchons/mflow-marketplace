---
name: read-model
version: 2
title: หน้า list ที่คนอ่านมาก: read model ใน Redis ผ่าน outbox และ RabbitMQ
prefix: RM
requires: [jobs]
topics: [read-model]
origin: the user's design 2026-11
---

แพ็กนี้คือกติกากลางของหน้า list หรือหน้าค้นหาที่ผู้ใช้จำนวนมากเปิดพร้อมกันและอ่านตลอดวัน จนฐานข้อมูลหลักรับการอ่านไม่ไหว หน้าเหล่านี้อ่านจาก read model ใน Redis แทนฐานข้อมูล ฐานข้อมูลยังเป็นตัวจริงเสมอ: การบันทึกเขียนฐานข้อมูลพร้อมแถว outbox ใน transaction เดียว แล้วตัวส่งต่อส่ง event เข้า RabbitMQ และ consumer อัปเดต Redis ตาม version ของรายการ ผู้ใช้จึงเห็นผลการบันทึกและ error ทันที ข้อมูลไม่หายเมื่อ broker ล่ม และ read model สร้างใหม่จากฐานข้อมูลได้ทุกเมื่อ

## ครอบคลุม

- เมื่อไรควรใช้ read model และเมื่อไรไม่ควร
- ลำดับการเขียน: ฐานข้อมูลและ outbox ใน transaction เดียว
- ตัวส่งต่อ outbox ไป RabbitMQ, การส่งอย่างน้อยหนึ่งครั้ง
- consumer ที่ใช้ซ้ำได้ปลอดภัยด้วย id และ version, ack หลังอัปเดต Redis
- การลองใหม่ dead-letter queue และการส่ง event ที่ค้างใหม่
- รูปของรายการใน Redis และ index ของ filter และ sort
- การกรองตามสิทธิ์และขอบเขตข้อมูลทุกครั้งที่อ่าน
- การสร้าง read model ใหม่ทั้งหมด และการเทียบกับฐานข้อมูลตามรอบ
- เมื่อ Redis หรือ RabbitMQ ล่ม
- ความสดของข้อมูลหลังบันทึก และการบอกหน้าที่เปิดอยู่
- ตัวเลขสุขภาพของสายข้อมูลบนจองาน

## ไม่รวม

- cache ทั่วไปของ master data ค่าตั้งระบบ และตัวเลือก dropdown: เป็นเรื่องของ tech-stack (cache ใน process แล้ว Redis เมื่อหลาย instance) ไม่ต้องใช้แพ็กนี้
- หน้า detail และการแก้ไข: อ่านและเขียนฐานข้อมูลตามปกติ read model มีเฉพาะช่องที่หน้า list ใช้
- การจับการเปลี่ยนแปลงจาก log ของฐานข้อมูล (CDC เช่น Debezium) และ Kafka: ใช้เฉพาะโปรเจกต์ที่มี dashboard สดขนาดใหญ่ ตัดสินในโปรเจกต์นั้น
- report และการรวมยอด: ใช้ตารางสรุปที่งานตั้งเวลาคำนวณ (แพ็ก `jobs`)
- การส่งการแจ้งเตือนถึงผู้ใช้: แพ็กนี้บอกแค่ว่า read model เปลี่ยน ช่องทาง push เป็นเรื่องของโปรเจกต์

## คำของโปรเจกต์

| คำ | ความหมาย | ตัวอย่าง |
|---|---|---|
| `{app}` | ชื่อสั้นของระบบ ใช้นำหน้า key ใน Redis และชื่อ queue | `ops` |
| `{entity}` | ชนิดรายการที่มี read model | `job` |
| `{list_screen}` | หน้าที่อ่านจาก read model | หน้ารายการงาน |
| `{scope_fields}` | ช่องที่ใช้กรองตามขอบเขตข้อมูลของผู้ใช้ | `branch_id`, `department_id` |
| `{api_prefix}` | ส่วนหน้าของ route API | `/api/v1` |
| `{job_view_key}` | สิทธิ์ดูจองาน (คำเดียวกับแพ็ก `jobs`) | `JOBS.View` |
| `{job_manage_key}` | สิทธิ์สั่งสร้างใหม่และส่ง event ที่ค้างกลับไปทำ (คำเดียวกับแพ็ก `jobs`) | `JOBS.Manage` |

## ชั้น stack

- `stack/dotnet.md`: ASP.NET Core กับ EF Core: outbox ใน `SaveChanges`, ตัวส่งต่อเป็น `BackgroundService`, `RabbitMQ.Client`, `StackExchange.Redis` และ index ของ Redis
