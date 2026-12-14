# HANDOFF: Time-Loop Apocalypse Survival Simulator

## 1. Project Overview
เว็บเกมแนว Text-Based Survival Simulation (แรงบันดาลใจจาก *1 ใน 8 พันล้าน* + นิยายจีนย้อนเวลาสร้างบังเกอร์) รันแบบ Pure Static Frontend สำหรับโฮสต์บน GitHub Pages โดยไม่ต้องใช้ Backend/Database

- **Core Concept:** ผู้เล่นย้อนเวลากลับมา 10 วันก่อนวันสิ้นโลก พร้อมความทรงจำจากชาติก่อน ต้องระดมทุน ตุนเสบียง และอัปเกรดบังเกอร์ โดยมีกลไก **Timeline Divergence (%)** ที่ยิ่งโกงอนาคตมาก ยิ่งมีโอกาสสุ่มเจอ **Anomaly Events (เหตุการณ์นอกบท)**
- **Tech Stack:** HTML5, Tailwind CSS (CDN), Vanilla JavaScript (ES6), Google Fonts (`Sarabun`)

## 2. Folder Structure
```text
/
├── index.html          # โครงสร้าง UI (Start / Game / End Screen)
├── HANDOFF.md          # เอกสารส่งมอบงาน
├── css/
│   └── style.css       # Custom Animation & Scrollbar
└── js/
    ├── data.js         # ข้อมูลภัยพิบัติ, บทนำ, อีเวนต์ทั้งหมด (Declarative Schema)
    └── engine.js       # State Machine, ตัวประมวลผล Effect, ระบบกัน Softlock
