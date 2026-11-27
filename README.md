# 山海走营 · 麦理浩径一二段

**免费分享网址：[打开手机攻略](https://yh568236729-del.github.io/hiking-route-planner_xgmlhj/)**

源码在`main`分支，已构建静态文件在`gh-pages`分支。2026-11-27已完成GitHub Pages发布，内容校验与构建CI通过；分享地址的360/390/430/1440px、真实DEM三维和故障降级验收通过，skipped=0。

这是先采用的免费分享方案，不需要另买域名或开通云账号。当前环境可访问；尚未取得中国大陆各运营商的直连测量结果，不能保证所有地区稳定打开。网页运行不依赖Google、在线字体或GitHub/raw资源；首次加载后的路书和GPX可离线查看。

为3人制作的手机走营攻略：D1 11:00北潭涌起步，两天完成完整一、二段，两晚以浪茄湾、北潭凹官方指定营地为主选，D3早晨离开。真实DEM三维、8048点官方路线、33处设施/补给点、营地支线、海拔剖面和离线路书。

手机地图A方案：默认平面、北朝上；可切换香港官方影像及真实三维，叠加官方中文地名。正文预览便于上下滚动，点“打开地图”进入单指拖动/双指缩放的独立地图，返回时恢复阅读位置。营地、厕所、饮水、补给和下撤可组合筛选且保持视角；近点聚合，点位详情固定在地图底部，支持列表选择及原有来源/高德定位。

此版本可以部署到独立域名根目录，也可以部署到GitHub Pages项目子目录。CSS、JS、照片、轨迹、DEM均随站点部署；不依赖Google、在线字体或运行时GitHub/raw域名资源。唯一在线底图依赖为香港地政总署官方API；外部点位定位为高德URI，显式使用WGS84坐标参数。

## 安装与构建

Node.js 24：

```sh
npm ci
npm run verify:selftest
npm run verify:content
npm run build
npm run preview
```

部署产物在`dist/`。Vite使用相对base，根目录/子目录均可；Service Worker按站点路径划分缓存和作用域，不删除同一域名下其他项目的缓存。

## 可选：面向中国大陆的正式托管

[导入此仓库到腾讯云EdgeOne Pages](https://console.cloud.tencent.com/edgeone/pages/new?repository-url=https%3A%2F%2Fgithub.com%2Fyh568236729-del%2Fhiking-route-planner_xgmlhj)

| 配置 | 值 |
|---|---|
| 仓库 | yh568236729-del/hiking-route-planner_xgmlhj |
| 部署分支 | main |
| 根目录 | / |
| 安装命令 | npm ci |
| 构建命令 | npm run build |
| 输出目录 | dist |
| Node | 24 |

在自己的腾讯云账号中连接仓库并选择上述构建设置，绑定实际可用的自定义域名。推送部署分支后，EdgeOne可自动构建发布。

**没有登录托管账号、绑定域名及中国大陆实测前，不能声称已经获得国内可用的分享网址。** 查询2026-11-27官方规则：默认项目/部署域名面向大陆存在限制；含大陆区域的默认预览链接仅3小时，不含大陆区域的默认域名在大陆返回401。正式分享应使用自定义域名；选含大陆节点区域时域名需备案。不含大陆节点的自定义域名不要求该备案条件，但仍需实际大陆网络验收，不能保证各运营商表现。

官方依据：[域名管理](https://edgeone.cloud.tencent.com/pages/document/162936836982489088)、[Git仓库导入](https://edgeone.cloud.tencent.com/pages/document/162936669376004096)。不在仓库、聊天或前端代码中存放账号密码和API Token。

## GitHub Pages备用部署

本仓库现已采用`gh-pages`分支根目录发布，分享地址见页面顶部。`main`推送只触发内容检查及构建，未声明它会自动更新网页；更新网页还需要发布新的`gh-pages`静态文件。

如果改用仓库内的手动Actions发布：

1. 仓库Settings → Pages → Source切换为GitHub Actions。
2. Actions运行`Publish GitHub Pages backup`工作流，使用最新main源码构建发布。
3. 等待真实部署成功，再访问返回的URL。

GitHub Pages地址不视为“中国大陆稳定访问”的验收结论。域名管理、访问地区与是否使用代理都应在正式使用的手机网络上复核。

## 本地浏览器验证

构建后运行`node qa/serve.mjs`，再在另一终端运行：

```sh
npm run verify:portability
```

它真实验证根目录和`/hiking-route-planner_xgmlhj/`两种路径下的资源、DEM非零高程、WGS84高德链接、Service Worker和离线正文/GPX。完整手机交互检查：

```sh
# Windows PowerShell
$env:GUIDE_URL='http://127.0.0.1:4183/hiking-route-planner_xgmlhj/'
npm run verify:browser
npm run verify:mobile-map
```

使用系统Chrome，不模拟地图数据。部署后把GUIDE_URL改为真正分享地址，再从实际大陆网络冷启动测试首页、图片、底图、DEM、地图交互和离线恢复，保存当次结果。

## 数据与使用条件

- 官方基准24.1km，坐标计算24.463km；进出营及道路支线另计，三天已绘约26.58km。下载GPX仅含主线，GeoJSON另含支线。
- 两晚都是漁护署指定营地，图钉不是边界或预留营位。浪茄局部围封和M021施工以官方公告、现场标识为准。
- 两处营地季节性溪涧不计可靠饮用水。6L/人是依赖次日已确认补给的规划算例，补给不确认就不适用。
- 未核实沿线连锁便利店，士多按区域标示且不保证营业；行前确认供水、营位、交通和天气。
- 正文及已准备的轨迹可离线；底图、外部导航和最新公告仍需联网。初次访问需联网准备缓存。
- 研究来源见`research/SOURCES.md`，渠道覆盖限制见`research/RESEARCH.md`，技能/依赖见`SKILLS_AND_DEPENDENCIES.md`。

## 署名

官方路线与设施：香港漁护署/CSDI。底图、影像和中文地名：Map / Aerial Photograph from Lands Department，香港地政总署。支线：©OpenStreetMap contributors，ODbL，FOSSGIS Valhalla步行路由，非实地踏勘。DEM：Mapzen/AWS Terrain，USGS SRTM/GMTED2010、NOAA ETOPO1。图标：Lucide，ISC。照片Quince Pan摄于2017-01-10，CC BY-SA4.0，使用Neihou缩小转码版本；不是当前营地状态。自有代码MIT，第三方数据、标志和照片保留原许可。

内部任务指令、个人工作路径、账户配置、日志和凭据不进入此公开仓库。旧版本完整验收证据保留在本地交付包中，本仓库仅保留可公开复现的校验脚本与数据。
