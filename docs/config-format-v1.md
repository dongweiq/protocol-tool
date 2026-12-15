# 协议配置格式 v1（草案，已冻结用于 MVP）

核心思想：不统一各家协议内容，只统一“描述协议的方法”。
一份配置 = 一个设备的协议。换设备只换配置，解析引擎不变。

借鉴来源：
- 字段属性模型借鉴 cantools 的 signal 定义：起始位置、长度、大小端、有无符号、倍率 scale、偏移 offset、单位 unit、枚举 choices、位定义 bits。
- 按命令字分支借鉴 Kaitai Struct 的 switch-on：先读命令字段，再按值选择字段组。
- 配置文件组织借鉴 Serial Studio 的 .ssproj：连接、帧定义、字段分组分开。

## 帧结构（frame）
- header: 帧头字节数组，如 [170, 85] 即 AA 55；Modbus 这类没有固定帧头的协议，可把站地址等固定字节写进帧头（如 [1] 表示站地址 1）
- lengthField: { offset, size } 长度字段所在位置；其值 = 从命令字段起、到校验前为止的字节数；**可省略**——如 Modbus 的字节数字段只计数据区字节数，与本定义语义不同时就不要配长度字段，流式拆帧会改用试探解析（从短到长试，第一个完整通过校验的前缀即一帧）
- checksum: { type: crc16_modbus | sum8 | xor8 | none, size, endian: little|big }
  校验范围：整帧去掉校验字节本身。

## 命令分支（commands）
- commandField: { offset, size } 命令字段位置
- commands: 以命令值（十六进制字符串，如 "0x21"）为键，每条命令有 name 和 fields 数组
- fields 按顺序排列，偏移自动顺延（从命令字段之后开始），不用手写每个偏移

## 字段（field）
- name 字段名
- type: uint8 | int8 | uint16 | int16 | uint32 | int32 | float32 | enum | bits | bytes
- size: 仅 bytes 类型需要（字节数）；数值类型由 type 决定
- endian: little | big（多字节时）
- scale / offset: 物理值 = 原始值 × scale + offset
- min / max: 可选有限数字，只对数值类型生效；按 scale/offset 之后的物理值判断，边界含等号，允许单界或 min==max，min 不能大于 max。超限只提示、不算帧错误，拼帧发送不拦截
- unit: 单位字符串
- choices: enum 类型的取值对照 { "0": "关", "1": "开" }
- bits: bits 类型的位对照 { "0": "运行", "1": "故障" }，size 固定 1 字节（v1）

## v1 明确不支持（避免范围膨胀）
- 可变长字段按表达式计算长度（v2 再加，先用命令分支 + 固定结构覆盖绝大多数联调场景）
- 多级嵌套结构

## 配置格式 v1.1：ASCII 行协议（2026-12-04，v0.11）

v1 只做二进制帧；v1.1 加上以换行结尾的文本行。同一份配置要么是二进制（`frame.kind` 缺省或 `"binary"`），要么是 ASCII（`"ascii"`），两者不混用。

### 行结构（frame）
- kind: `"ascii"`
- mode: `"delimited"`（分隔符切 token，如 NMEA）或 `"keyvalue"`（每段是 `键=值`）；缺省为 delimited
- terminator: `"\n"` 或 `"\r\n"`（拼行时用的行尾；拆帧时 `\n` 与 `\r\n` 都认）
- delimiter: token / 段之间的分隔符，如 `","`（缺省 `","`）
- prefix: 行首前缀，如 `"$"`；解析时要求行以它开头，拼行时自动加上；没有前缀就不写
- checksum: `{ type: "nmea" }` 或 `{ type: "none" }`。nmea 是行尾 `*HH`：行首前缀与 `*` 之间全部字符按字节异或，结果两位大写十六进制。ASCII 不支持 crc16_modbus / sum8 / xor8
- 没有 header / lengthField：一行就是一帧，行尾换行就是帧边界

### 命令分支（commands）
- delimited 模式：commandField: `{ token: 0 }`，第几个 token 是命令标识（0 起）。命令键是文本，如 `"GPGGA"`，不是 `0x..`
- keyvalue 模式：commandField: `{ key: "TYPE" }`，`TYPE=STATUS` 这一段的值就是命令键；字段的键在字段里写，如 `{ "name": "温度", "key": "TEMP", "type": "number" }`，没写 key 时用字段名
- kvSeparator: 键值分隔符，缺省 `"="`

### 字段（field）
- 只有三种类型：`number`（十进制数，可配 scale / offset / unit）、`string`（原文）、`enum`（文本对照，如 `{"1": "GPS 定位"}`）
- min / max: 可选有限数字，只对 `number` 生效；按 scale/offset 之后的物理值判断，边界含等号，允许单界或 min==max，min 不能大于 max。超限只提示、不算帧错误，空值 null 不判断，拼帧发送不拦截
- delimited 模式：字段按顺序取命令 token 之后的 token；空 token（如 NMEA 里没定位时留空）解析为 null，不算错
- keyvalue 模式：字段按 key 取值，行里缺了这个键就报错

### 示例
- `examples/gpgga.json`：GPS NMEA $GPGGA 定位语句，14 个字段，标准例句 `$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47`
- `examples/kv-sensor.json`：`TYPE=STATUS,TEMP=23.5,HUM=53.3,BAT=87`，另有一条 `TYPE=ALARM` 告警命令

### v1.1 的边界
- JS / Python / C 三端代码生成暂不支持 ASCII 配置，点生成时明确提示；Markdown 协议文档支持 ASCII
- CSV / xlsx 协议表导入只生成二进制配置，ASCII 配置目前手写 JSON 或从示例库改

## 开发排期（2026-11-26 起，目标 v0.1 自用版 2026-12-10 前后）
1. 11-26 ~ 11-27 配置格式 v1 + 解析引擎 + 自动化测试
2. 11-28 ~ 12-02 网页界面：粘贴十六进制 / 模拟设备发送，实时解析，原始帧与字段对照
3. 12-03 ~ 12-05 接 Web Serial（电脑 Chrome）真实串口收发
4. 12-06 ~ 12-08 Web Bluetooth（BLE）连接 + 录制/回放
5. 12-09 ~ 12-10 配置编辑界面 + 打磨，交付 v0.1，用户拿真实设备联调验收
注：时间为目标排期，真机联调阶段需要用户配合测试并反馈录制数据。
