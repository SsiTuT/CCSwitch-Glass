# 雾屿 2.2 · CC Switch 本地壁纸

本地 WebView2 扩展，适配 Windows 上的 CC Switch 4.0.64。更新插件后，完整退出 CC Switch 再从原快捷方式启动。启用了静默启动时，可从系统托盘打开主窗口。

## 使用

- 在 CC Switch 左上角点山形图标，或按 **Alt + Shift + G**。按 Esc 收起。
- **壁纸与玻璃 → 本地** 选择图片或视频。视频默认静音循环，可以暂停、继续。WebView2 通知页面不可见时自动暂停，恢复显示后继续。手动暂停状态会保留。
- **壁纸库** 以两列展示封面。点击右上角星形可收藏或取消收藏。用搜索框、分类和标签筛选，滚动加载更多。点 **本地导入** 可一次选择多张图片或多个视频，导入列表仅在当前窗口可用。已应用的壁纸会单独保存。
- 打开壁纸库可以直接浏览安装时生成的本机封面。首次播放原视频时，点 **复制创意工坊路径 → 选择文件夹**。把复制的路径粘贴到系统选择器的地址栏，按回车，再确认目录。也可以选单个项目目录或普通壁纸文件夹。路径按钮仅在安装时能找到 Steam 目录时显示。
- **刷新** 用于重新扫描目录或恢复读取权限。**移除** 忘记连接的目录，回到安装时的索引，保留当前壁纸和收藏。点预设可切回内置背景。
- 系统选择器不可用时，在壁纸库底部使用 **兼容导入**。兼容方式会在本地缓存当前所选文件，需有足够可用空间。重新打开时可能需要重新选择目录。
- **圆角与间距** 调整卡片、胶囊、侧栏、模式按钮以及上下内边距。关闭顶部开关可暂停美化，保留选择。**恢复默认** 同时清除当前壁纸选择和布局自定义项。

## 文件与隐私

支持 JPG、PNG、WebP、GIF、BMP、AVIF 和常见 MP4、WebM，也可尝试 MOV、M4V、MKV。视频按源时间戳播放，最多预取 3 帧，卡顿时跳过过期帧。将毛玻璃模糊设为 0 可关闭背景滤镜。视频能否播放取决于文件编码与系统解码能力。推荐 H.264 或 VP9。没有人为设置的 25 MB 文件上限，超大图片仍会受显存、内存和浏览器图像尺寸限制。

选择文件夹后读取目录内的项目描述与媒体。Wallpaper Engine 视频项目按 project.json 定位主视频，场景包和网页项目直接跳过，不进入列表、收藏、标签或搜索结果。原生选择器优先保存文件引用。浏览器要求重新授权时，点 **重新连接** 或 **刷新**。

安装或更新扩展时，BuildGallery.ps1 会在本机读取 Steam 目录下的 Wallpaper Engine 项目，保存标题、标签、项目编号和 480 × 270 的 JPEG 封面。缓存文件是 `%LOCALAPPDATA%\CCSwitch-Glass\extension\workshop.json` 和 `%LOCALAPPDATA%\CCSwitch-Glass\Gallery.html`。后者可直接打开预览本机壁纸，设置和收藏与 CC Switch 分开。不要把这两个文件发给其他人。工作区中的 Preview.html 只含界面示例。

扩展无需网络、后台服务或调试端口。选中的文件引用或兼容缓存保存在当前 WebView2 的 IndexedDB 中。样式选项与小型封面存放在扩展的本地存储。使用相同的扩展目录有助于保留配置。清除 WebView2 用户数据可能移除这些设置。

## 维护与测试

安装目录为 `%LOCALAPPDATA%\CCSwitch-Glass\extension`。在项目目录使用 PowerShell 运行 `.\Manage.ps1 Status` 检查状态，`.\Manage.ps1 Stage` 更新文件与路径提示，`.\Manage.ps1 Enable` 启用，`.\Manage.ps1 Disable` 移除本工具设置的启动参数。启停策略可能触发 Windows 管理员确认。操作后完整重开应用。保留原安装文件和快捷方式。CC Switch 页面结构或 WebView2 参数改变时可能需要更新扩展。

视频读取使用 [Mediabunny 1.66.8](https://www.npmjs.com/package/mediabunny/v/1.66.8) 的 BlobSource 和 VideoSampleSink，打包在本地 decoder.js。上游源代码可从该版本的 npm 包 src 目录取得。许可证见 extension/Mediabunny-LICENSE.txt。重建时在 src 目录运行 `npm ci`、`npm run build`。

测试在独立 WebView2 配置中运行。从独立的临时工作目录执行 `dotnet run --project <项目目录>\test\Probe.csproj -- <项目目录> movie`，可检验合成视频播放与暂停。参数 `file movie` 验证预览页，省略测试参数验证原有样式和大图。测试素材 sample.webm 是无声测试图。
