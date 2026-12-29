# 协议解析工具（Protocol Tool）

**在线试用：https://dongweiq.github.io/protocol-tool/**（打开即用，不用下载）

[English version](README_EN.md)（英文版）

配置驱动的串口 / 蓝牙私有协议解析工具，面向硬件团队的联调场景。

## 它解决什么问题

每家硬件公司的串口、蓝牙协议都是自定的：帧格式不同，每个字节的含义不同。
App、固件、测试三边往往各写一遍解析代码，协议一改就对不上，联调大量时间花在扯皮上。

这个工具的思路是：**不统一协议内容，只统一描述协议的方法。**
协议只在一份配置文件里定义一次，其余的都从它生成：

- 实时解析：原始帧按配置拆成带单位的字段，校验失败、帧头错误当场标出
- 字段值域提示：数值字段可配 min/max，按 scale/offset 后的物理值判断（含边界）；超限整行标红但不算帧错误、不拦截拼帧发送，CSV/xlsx 导入和代码/文档生成同步支持
- 一处配置，多处生成：同一份配置生成 **JS / Python / C 三端解析代码** 和一份 **Markdown 协议文档**，改协议后重新生成，三端永远一致（已做三端一致性自动化验证）
- 协议库：调好的配置起名字、写版本备注保存，团队成员一键切换到同一份协议；可复制条目作为变体继续修改；整库能一键导出为备份 JSON 文件，换电脑时恢复回来（合并或替换两种方式，恢复前逐条校验，坏文件整份拒绝）；可对比两份配置的命令与字段增删改
- 录制 / 回放：联调过程全程录制，回去重放复现问题。对比整段录制的平均、中位、最小和最大帧间隔，就能看出设备上报周期稳不稳。录制列表可按命令字过滤，只看某一命令的帧（过滤只影响查看，回放与导出仍是全部），点击任意一帧就能在解析区单独看它的字段（选中行高亮，不重新录制、不喂给趋势图）；回放速度可选 0.5 / 1 / 2 倍速或按录制时的原始间隔（最长等 5 秒），长录制复盘不用干等
- 拼帧发送：解析的逆操作，在工具里填字段值就能拼出一帧完整数据（长度、校验自动计算），可直接通过串口 / 蓝牙发给设备，不用手算字节
- 命令预置与定时发送：常用命令存成按钮，一点就发；还能按间隔循环发送（看门狗 / 轮询场景），间隔最短 100 毫秒，启动后立即发一次，发送失败自动停掉并提示
- 协议文档导入：把现成的 Excel 协议表直接选 .xlsx 文件导入（也可以另存为 CSV 粘进来），一键生成协议配置草稿，团队落地不用从零手写配置
- 配置校验：应用配置前自动检查（字段重名、类型不支持、位定义越界等），把低级错误拦在联调之前
- 内置协议示例库：Modbus RTU 读保持寄存器、BLE 温湿度传感器、GPS $GPGGA、key=value 温湿度行四个真实协议预置，一键载入并解析示例帧；协议库和示例库里的配置都能导出为示例 JSON 文件发给别人，收到的配置 JSON 文件也能导入成新预置
- ASCII 行协议：配置格式 v1.1 支持以换行结尾的文本行，如 GPS 的 NMEA $GPGGA 语句与 key=value 行；NMEA 异或校验、空字段、按行拆帧都已处理，示例库里有两个现成配置（$GPGGA / key=value 温湿度传感器）
- 数值字段趋势：选一个数值字段，实时画最近 30 / 60 / 120 帧的折线并显示当前 / 平均 / 最小 / 最大，图上有点线标出当前窗口的平均值；还可选第二个字段同图对比（如温度与湿度），同单位共用刻度、单位不同各自缩放并注明，字段配置 min/max 时显示带单位的值域上下限虚线，空序列也可查看，调传感器时不用再开另一个工具
- 模拟设备：没有硬件在手边时，按当前配置自动生成数据帧跑通全流程

数据只在本地浏览器处理，不经过任何服务器，适合私有协议。

## 快速开始

不需要安装、不需要服务器：

1. 直接打开在线版 https://dongweiq.github.io/protocol-tool/，或用电脑版 Chrome 打开本地 `dist/protocol-tool.html`（单文件，含全部功能）
2. 页面会自动解析一帧演示数据；点“开始模拟设备发送”可以看实时解析
3. 在第 5 块粘贴或修改协议配置（JSON），点“应用配置”立即生效
4. 在第 6 块生成你需要的代码或文档，下载使用
5. 真机调试：点“连接串口”或“连接蓝牙 BLE”（需要 Chrome 授权选择设备）

## 配置格式

见 [docs/config-format-v1.md](docs/config-format-v1.md)。
字段模型借鉴 cantools 的 signal 定义（大小端、倍率、偏移、单位、枚举、位定义），
按命令字分支借鉴 Kaitai Struct 的 switch-on 思路，引擎为原创实现。

示例配置：[examples/robot-status.json](examples/robot-status.json)；内置示例库另有 [examples/modbus-rtu-read-registers.json](examples/modbus-rtu-read-registers.json)（Modbus RTU 读保持寄存器响应）、[examples/ble-sensor.json](examples/ble-sensor.json)（BLE 温湿度传感器），以及 v1.1 的 ASCII 行协议示例 [examples/gpgga.json](examples/gpgga.json)（GPS NMEA $GPGGA 定位语句）、[examples/kv-sensor.json](examples/kv-sensor.json)（key=value 温湿度行）

## 开发与测试

```bash
# 解析引擎测试（6 个用例）
node tests/parser.test.js

# 代码生成三端一致性测试（JS / Python / C 解析同一帧结果一致）
node tests/codegen.test.js

# v0.3 新功能测试（拼帧编码器 / 拆帧器 / 配置校验 / CSV 导入）
node tests/v03.test.js

# v0.4 新功能测试（Excel .xlsx 直接导入）
node tests/xlsx.test.js

# v0.7 新功能测试（通信记录导出 / 导入）
node tests/recording.test.js

# v0.8 新功能测试（数值字段趋势小图）
node tests/trend.test.js

# v0.6 新功能测试（内置协议示例库 / 无长度字段拆帧）
node tests/presets.test.js

# v0.9 新功能测试（英文版 README，中英文版本列表一致）
node tests/readme.test.js

# v0.10 新功能测试（命令预置与定时发送）
node tests/cmdpreset.test.js

# v0.11 新功能测试（ASCII 行协议 v1.1：$GPGGA / key=value 行）
node tests/ascii.test.js

# v0.18 新功能测试（协议库条目改名）
node tests/library-rename.test.js

# v0.23 新功能测试（配置对比 diff）
node tests/config-diff.test.js

# v0.38 新功能测试（录制列表 hex 命中高亮）
node tests/recording-hex-highlight.test.js

# v0.37 新功能测试（趋势图平均线）
node tests/trend-average.test.js

# v0.36 新功能测试（录制列表 hex 子串搜索）
node tests/recording-hex-search.test.js

# v0.35 新功能测试（解析结果导出 CSV）
node tests/parsed-csv.test.js

# v0.34 新功能测试（录制帧间隔统计）
node tests/recording-interval-stats.test.js

# v0.33 新功能测试（异常帧一键导出）
node tests/anomaly-export.test.js

# v0.32 新功能测试（趋势图超限点标记）
node tests/trend-out-of-range.test.js

# v0.31 新功能测试（录制列表按状态过滤）
node tests/recording-status-filter.test.js

# v0.30 新功能测试（协议库条目摘要预览）
node tests/library-summary.test.js

# v0.29 新功能测试（趋势图数据点读数）
node tests/trend-readout.test.js

# v0.28 新功能测试（录制列表解析状态徽标）
node tests/recording-status.test.js

# v0.26 新功能测试（趋势图值域参考线）
node tests/trend-reference.test.js

# v0.25 新功能测试（回放速度可调）
node tests/replay-speed.test.js

# v0.24 新功能测试（字段值域校验提示）
node tests/field-range.test.js

# v0.22 新功能测试（趋势图双字段同图对比）
node tests/trend-compare.test.js

# v0.21 新功能测试（录制记录按命令过滤查看）
node tests/recording-filter.test.js

# v0.20 新功能测试（协议库条目复制一份）
node tests/library-duplicate.test.js

# v0.17 新功能测试（趋势数据导出 CSV）
node tests/trend-csv.test.js

# v0.16 新功能测试（排序选择记忆到本机）
node tests/library-sort-pref.test.js

# v0.15 新功能测试（协议库排序切换）
node tests/library-sort.test.js

# v0.14 新功能测试（协议库按名称搜索过滤）
node tests/library-search.test.js

# v0.13 新功能测试（协议库整库备份：导出备份 JSON / 从备份恢复）
node tests/library-backup.test.js

# v0.12 新功能测试（示例库扩展：导出示例 JSON / 从文件导入新预置）
node tests/preset-io.test.js

# 成品回归测试（打包单文件语法与完整性）
node tests/dist.test.js

# 重新打包单文件网页版
python3 build.py   # 产物在 dist/protocol-tool.html
```

## 目录结构

- `src/field-range.js` 字段物理值域判断与格式化（零依赖，浏览器与 Node 共用）
- `src/config-diff.js` 配置对比（命令与字段增删改、属性和顺序变化，纯函数，浏览器与 Node 共用）
- `src/ascii.js` ASCII 行协议（配置格式 v1.1：NMEA $GPGGA / key=value 行的解析、拼行、行拆帧，浏览器与 Node 共用）
- `src/parser.js` 协议解析引擎（浏览器与 Node 通用）
- `src/encoder.js` 拼帧编码器（解析的逆操作）
- `src/recording.js` 通信记录导出/导入（hex 文本 / JSON，自动识别格式）与帧间隔统计
- `src/recording-filter.js` 录制记录按命令过滤（按当前配置提取命令字，含 ASCII 行协议；纯函数，浏览器与 Node 共用）
- `src/recording-inspect.js` 录制列表点击单帧解析（选中下标归一化、单帧取出拷贝、只解析不重新录制/不喂趋势的 render 选项；纯函数，浏览器与 Node 共用）
- `src/recording-status.js` 录制帧解析状态判定与汇总（纯函数，浏览器与 Node 共用）
- `src/replay-speed.js` 回放速度（0.5 / 1 / 2 倍速与原始间隔的等待毫秒计算；纯函数，浏览器与 Node 共用）
- `src/trend.js` 数值字段趋势（最近 N 帧序列、统计与平均线、SVG 折线坐标、双字段对比的共用/独立刻度、值域参考线，浏览器与 Node 共用）
- `src/cmdpreset.js` 命令预置与定时发送（预置校验、拼帧、循环调度器、列表序列化，浏览器与 Node 共用）
- `src/library-search.js` 协议库按名称搜索过滤（纯前端过滤函数，关键字只匹配名称、大小写不敏感，浏览器与 Node 共用）
- `src/library-backup.js` 协议库整库备份（导出备份 JSON / 从备份恢复：合并或替换，逐条校验，浏览器与 Node 共用）
- `src/presets.js` 内置协议示例库（Modbus RTU / BLE 温湿度传感器预置）与示例 JSON 导出/导入（浏览器与 Node 共用）
- `src/framing.js` 流式拆帧器（处理粘包 / 半包 / 杂字节，无长度字段的配置也可拆帧）
- `src/importer.js` CSV 协议表导入器（行数据 -> 配置，CSV 与 xlsx 共用）
- `src/xlsx.js` Excel（.xlsx）直接导入器（zip 解包 + 工作表解析，零外部依赖）
- `src/validate.js` 配置校验器
- `src/codegen.js` 代码与文档生成器（JS / Python / C / Markdown）
- `web/template.html` 网页界面模板
- `examples/` 示例协议配置
- `tests/` 自动化测试
- `dist/` 打包好的单文件成品

## 版本

- v0.38：录制列表 hex 命中高亮——hex 搜索命中时在帧的 hex 文本里高亮标出命中的那一段（多处命中都标，奇数长度跨半字节也只标命中的字；ASCII 帧标出对应的文本字符），找字节序列一眼看到位置（详见 CHANGELOG.md）
- v0.37：趋势图平均线——第 11 块折线图上新增点线平均线（带「平均」标签，主字段与对比字段各一条，共用/独立刻度都与折线同刻度定位），统计区同步显示平均值，波动大时一眼看出偏离多少；空序列不画（详见 CHANGELOG.md）
- v0.36：录制列表按 hex 子串搜索——第 4 块新增 hex 搜索框，可按原始字节十六进制子串与命令、状态过滤叠加筛选（详见 CHANGELOG.md）
- v0.35：解析结果导出 CSV——第 4 块按当前配置解析整段录制，每帧一行、每个字段一列，保留异常帧，不受列表过滤影响（详见 CHANGELOG.md）
- v0.34：录制帧间隔统计——第 4 块显示整段录制时长与相邻帧间隔的平均值、中位数、最小值和最大值，跳过缺少时间的帧对，注明因时间倒退未计的间隔数（详见 CHANGELOG.md）
- v0.33：异常帧一键导出——从整段录制中只导出异常帧（hex 或 JSON），不受命令和状态过滤影响，文件可直接导入回放（详见 CHANGELOG.md）
- v0.32：趋势图超限点标记——字段配了 min/max 时，超出值域的数据点在折线上标成红点（主字段与对比字段都标，恰好等于界不算超限），统计区报超限点个数，悬停读数注明高于上限/低于下限（详见 CHANGELOG.md）
- v0.31：录制列表按状态过滤——第 4 块命令下拉旁新增状态下拉，可只看异常帧（校验失败、未定义命令、无法识别、解析异常），也可只看正常或某一种状态，选项带帧数并与命令过滤叠加；全部正常时选“只看异常”会明确提示没有异常帧，过滤只影响列表查看，回放与导出仍是全部帧（详见 CHANGELOG.md）
- v0.30：协议库条目摘要预览——第 7 块在名称和保存时间下方显示帧类型、命令数、字段数与版本备注，切换前即可比较各份配置（详见 CHANGELOG.md）
- v0.29：趋势图数据点读数——第 11 块鼠标悬停或点击（触摸按下也行）折线附近，显示最近数据点的序号与数值并在图上标出竖线和标记点；双字段对比时两条线各自的最近点都显示，移开鼠标收起，新数据进来时按指针原位置刷新读数（详见 CHANGELOG.md）
- v0.28：录制列表解析状态徽标——每帧显示正常、校验失败、未定义命令、无法识别或解析异常徽标，标题带状态详情，过滤栏汇总全部录制状态；页面按录制对象缓存状态，避免录制过程中重复解析全部帧（详见 CHANGELOG.md）
- v0.27：录制列表点击单帧解析——第 4 块录制列表每一帧都可点击（键盘回车也行），第 3 块解析区单独显示这一帧的字段并高亮选中行，标题带原帧号与录制时间；命令过滤后仍按原下标点中正确的帧，二进制与 ASCII 行协议都支持，单帧查看不重新录制、不喂给趋势图，回放中点击会先停下回放（详见 CHANGELOG.md）
- v0.26：趋势图值域参考线——主字段与对比字段配置 min/max 时显示带单位的上下限虚线，数据与界的并集决定独立/共用刻度；空序列也能显示值域，统计区列出具体界值（详见 CHANGELOG.md）
- v0.25：回放速度可调——第 4 块新增回放速度下拉，可选 0.5 / 1 / 2 倍速（1 倍速是原来的每帧 0.5 秒）或按录制时的原始时间间隔回放（没记时间的帧按 0.5 秒、间隔太长最多等 5 秒）；回放中改速度对下一帧立即生效，状态区显示当前速度（详见 CHANGELOG.md）
- v0.24：字段值域校验提示——数值字段可配 min/max（物理值、含边界），解析超限整行标红提示但不算帧错误；配置校验、CSV/xlsx 值域列、JS/Python 解析提示、Markdown 值域列与 C 字段注释同步支持（详见 CHANGELOG.md）
- v0.23：配置对比（diff）——第 7 块协议库可选择两份配置，列出基本信息、帧结构、命令字段、命令与字段增删改及字段顺序变化；字段按名称匹配，十六进制命令键忽略大小写与前导零，只看不改动配置（详见 CHANGELOG.md）
- v0.22：趋势图双字段同图对比——第 11 块新增对比字段下拉（默认不对比），可选第二个数值字段与主字段画在同一张图上（蓝/橙两条线带图例，可来自不同命令）；同单位共用同一刻度，单位不同各自按最小–最大缩放并在统计区注明只看变化是否同步；两字段统计分行显示，切换/清空/窗口/回放都联动，CSV 仍只导出主字段（详见 CHANGELOG.md）
- v0.21：录制记录按命令过滤查看——第 4 块新增命令下拉与录制列表，下拉按录制中实际出现的命令（含帧数与命令名，无法识别的帧单独一项）过滤显示，列表保留原帧号与时间；二进制与 ASCII 行协议都按当前配置提取命令字，过滤只影响查看，回放与导出仍是全部帧（详见 CHANGELOG.md）
- v0.20：协议库条目复制一份——每行新增“复制一份”按钮，副本紧跟原条目插入，名字自动加“（副本）”，重名时递增编号；配置深拷贝，保留版本备注与其他字段；同时修复改名/删除因重读库后对象引用变化而失效的问题（详见 CHANGELOG.md）
- v0.19：配置版本戳——生成的 JS / Python / C 代码与 Markdown 协议文档标注配置版本、配置哈希与工具版本；对象键顺序不影响哈希，未标注版本时明确提示，方便团队核对产物（详见 CHANGELOG.md）
- v0.18：协议库条目改名——第 7 块协议库每行新增“改名”按钮，点一下输入新名字即可改（不用删了重存）；改名只改名字，版本备注、保存时间与配置本体都不动；新名字不能为空、不能与库里另一条重名，改名失败会提示原因（详见 CHANGELOG.md）
- v0.17：趋势数据导出 CSV——第 11 块趋势区新增“导出 CSV”按钮，按采集顺序导出当前序列（序号从 1 起、数值原样输出，表头带所选字段单位），文件名含字段名与时间戳；空序列提示“暂无趋势数据可导出”（详见 CHANGELOG.md）
- v0.16：排序选择记忆到本机——第 7 块协议库的排序下拉选择存入本机 localStorage，下次打开工具自动沿用上次选的排序（按保存时间倒序或按名称 A→Z）；没存过、存的值非法或浏览器禁写存储时都回落到默认的按保存时间倒序，不影响正常使用（详见 CHANGELOG.md）
- v0.15：协议库排序切换——第 7 块协议库搜索框旁新增排序下拉，默认按保存时间倒序（最新保存的在最上面），也可切换为按名称 A→Z（中文按拼音排在前面，英文按字母排在后面，不区分大小写）；排序只改变显示顺序，不改动库内容，可与搜索过滤叠加使用（详见 CHANGELOG.md）
- v0.14：协议库按名称搜索过滤——第 7 块协议库新增搜索框，输入关键字只显示名称匹配的条目（不区分大小写，忽略首尾空白；只按名称匹配，版本备注不参与；右侧显示“显示 N / M 条”）；搜索只是过滤显示，不改动库内容；无匹配时提示换关键字；顺带修了一个过滤后删除会删错条目的隐患（删除按条目本身定位，不再用过滤后的下标）（详见 CHANGELOG.md）
- v0.13：协议库整库备份——本机协议库能一键导出为一个 JSON 备份文件（带格式标记与版本号，含全部配置的名称、版本备注与配置本体），换电脑时从备份文件恢复；恢复分合并（同名覆盖、其余保留）与替换整库两种方式，替换前弹确认框；恢复前逐条校验，不是备份文件、版本不支持、任一条配置坏了都整份拒绝，不会动现有配置（详见 CHANGELOG.md）
- v0.12：示例库扩展——协议库和示例库里的配置都能导出为示例 JSON 文件发给别人，收到的配置 JSON 文件也能导入成新预置（先校验，坏配置不入库；导入的预置存本机浏览器，可删除，同名覆盖旧的；导入的预置没有示例帧，载入后只换配置）（详见 CHANGELOG.md）
- v0.11：ASCII 行协议（配置格式 v1.1）——以换行结尾的文本行也能解析：GPS NMEA $GPGGA 语句（逗号分隔、$ 开头、*HH 异或校验）与 key=value 行；空字段记为 null、串口字节流按行自动拆帧；示例库新增两个 ASCII 预置；三端代码生成暂不支持 ASCII 配置，点生成时明确提示，Markdown 文档可正常生成（详见 CHANGELOG.md）
- v0.10：命令预置与定时发送——常用命令存成按钮一点就发，还能按间隔循环发送（看门狗/轮询），间隔最短 100 毫秒，发送失败自动停掉；预置存本机，换配置后失效的预置会标出来（详见 CHANGELOG.md）
- v0.9：英文版 README——完整英文版 README_EN.md 与中文版互相链接，新增测试保证两版版本列表一致（详见 CHANGELOG.md）
- v0.8：数值字段趋势小图——选一个数值字段画最近 30 / 60 / 120 帧折线，显示当前 / 最小 / 最大（详见 CHANGELOG.md）
- v0.7：通信记录导出/导入——录制的帧可导出为 hex 文本或 JSON 文件发给同事，对方导入后回放复现；坏文件报错带行号（详见 CHANGELOG.md）
- v0.6：内置真实协议示例库——Modbus RTU 读保持寄存器、BLE 温湿度传感器，一键载入并解析示例帧；模拟发送改为按当前配置通用生成（详见 CHANGELOG.md）
- v0.5：GitHub Pages 在线版——打开链接就能试用，不用下载；每次发版用 `scripts/publish-pages.sh` 同步更新在线版（详见 CHANGELOG.md）
- v0.4：Excel（.xlsx）协议表直接导入，不用再另存为 CSV；CSV 导入逻辑抽成行数据 -> 配置，与 xlsx 共用同一套生成逻辑（详见 CHANGELOG.md）
- v0.3：拼帧发送（编码器 + 串口/蓝牙发送）、CSV 协议表导入、配置校验、流式拆帧模块化；修复 v0.2 单文件打包时同名声明导致整页脚本报错的隐患，并加了成品回归测试防复发（详见 CHANGELOG.md）
- v0.2 团队版：一处配置生成三端代码 + 协议文档；协议库（多配置保存 / 切换 / 版本备注）
- v0.1 自用版：配置驱动解析、模拟发送、录制回放、Web Serial / Web Bluetooth 连接

## License

MIT
