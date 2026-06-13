// 全局配置
const CONFIG = {
    API_URL: 'https://api.doukan1.top/32.php',
    MAX_RETRIES: 3,
    TIMEOUT: 30000,
    CHUNK_SIZE: 1024 * 1024, // 1MB
};

// 全局变量
let currentVideoData = null;
let downloadHistory = JSON.parse(localStorage.getItem('downloadHistory') || '[]');
let isDownloading = false;

// DOM 元素
const elements = {
    urlInput: document.getElementById('urlInput'),
    savePath: document.getElementById('savePath'),
    clearBtn: document.getElementById('clearBtn'),
    selectPathBtn: document.getElementById('selectPathBtn'),
    parseBtn: document.getElementById('parseBtn'),
    downloadBtn: document.getElementById('downloadBtn'),
    message: document.getElementById('message'),
    videoInfoSection: document.getElementById('videoInfoSection'),
    progressSection: document.getElementById('progressSection'),
    historySection: document.getElementById('historySection'),
    // 视频信息字段
    videoCover: document.getElementById('videoCover'),
    videoTitle: document.getElementById('videoTitle'),
    videoAuthor: document.getElementById('videoAuthor'),
    videoLike: document.getElementById('videoLike'),
    videoComment: document.getElementById('videoComment'),
    videoShare: document.getElementById('videoShare'),
    videoUrl: document.getElementById('videoUrl'),
    audioUrl: document.getElementById('audioUrl'),
    copyLinkBtn: document.getElementById('copyLinkBtn'),
    copyAudioBtn: document.getElementById('copyAudioBtn'),
    // 进度条字段
    progressName: document.getElementById('progressName'),
    progressPercent: document.getElementById('progressPercent'),
    progressBar: document.getElementById('progressBar'),
    progressSpeed: document.getElementById('progressSpeed'),
    progressTime: document.getElementById('progressTime'),
    // 历史记录
    historyList: document.getElementById('historyList'),
};

// ==================== 事件监听 ====================

elements.clearBtn.addEventListener('click', () => {
    elements.urlInput.value = '';
    elements.urlInput.focus();
});

elements.parseBtn.addEventListener('click', parseLink);
elements.downloadBtn.addEventListener('click', downloadVideo);
elements.copyLinkBtn.addEventListener('click', () => copyToClipboard(elements.videoUrl.value, '视频链接'));
elements.copyAudioBtn.addEventListener('click', () => copyToClipboard(elements.audioUrl.value, '音频链接'));
elements.selectPathBtn.addEventListener('click', selectDownloadPath);

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
});

// ==================== 主要功能 ====================

/**
 * 初始化应用
 */
function initializeApp() {
    loadDownloadHistory();
    // 检查是否支持本地文件访问
    checkBrowserCapabilities();
}

/**
 * 检查浏览器功能
 */
function checkBrowserCapabilities() {
    // 检查是否支持 File System Access API
    if (!window.showDirectoryPicker) {
        elements.selectPathBtn.disabled = true;
        elements.selectPathBtn.title = '您的浏览器不支持此功能';
        showMessage('info', '💡 提示：您的浏览器不支持直接选择下载文件夹，将使用浏览器默认下载位置');
    }
}

/**
 * 解析抖音链接
 */
async function parseLink() {
    const input = elements.urlInput.value.trim();
    
    if (!input) {
        showMessage('error', '⚠️ 请输入抖音链接或口令');
        return;
    }

    try {
        elements.parseBtn.disabled = true;
        elements.parseBtn.textContent = '🔄 解析中...';

        // 提取链接
        const url = extractUrl(input);
        
        if (!url) {
            showMessage('error', '❌ 无法识别链接格式，请确保链接或口令正确');
            return;
        }

        // 调用 API 解析
        const videoData = await fetchVideoData(url);
        
        if (videoData) {
            currentVideoData = videoData;
            displayVideoInfo(videoData);
            elements.downloadBtn.disabled = false;
            showMessage('success', '✅ 链接解析成功！');
        }
    } catch (error) {
        console.error('解析错误:', error);
        showMessage('error', `❌ 解析失败: ${error.message}`);
    } finally {
        elements.parseBtn.disabled = false;
        elements.parseBtn.textContent = '🔍 解析链接';
    }
}

/**
 * 从输入中提取抖音链接
 */
function extractUrl(input) {
    // 方式1: 直接是链接
    const directUrlMatch = input.match(/https?:\/\/[^\s]+/);
    if (directUrlMatch) {
        return directUrlMatch[0];
    }

    // 方式2: 短链接（v.douyin.com）
    const shortUrlMatch = input.match(/https:\/\/v\.douyin\.com\/[^\s]+/);
    if (shortUrlMatch) {
        return shortUrlMatch[0];
    }

    // 方式3: 从口令中提取链接
    const commandMatch = input.match(/https[^\s]+/);
    if (commandMatch) {
        return commandMatch[0];
    }

    return null;
}

/**
 * 调用 API 获取视频数据
 */
async function fetchVideoData(url, retryCount = 0) {
    try {
        const encodedUrl = encodeURIComponent(url);
        const apiUrl = `${CONFIG.API_URL}?url=${encodedUrl}`;

        const response = await axios.get(apiUrl, {
            timeout: CONFIG.TIMEOUT,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });

        if (response.data && response.data.code === 200 && response.data.data) {
            return response.data.data;
        } else {
            throw new Error(response.data.msg || '解析失败');
        }
    } catch (error) {
        if (retryCount < CONFIG.MAX_RETRIES) {
            console.log(`重试 ${retryCount + 1}/${CONFIG.MAX_RETRIES}...`);
            await sleep(1000);
            return fetchVideoData(url, retryCount + 1);
        }
        throw error;
    }
}

/**
 * 显示视频信息
 */
function displayVideoInfo(videoData) {
    elements.videoCover.src = videoData.cover || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="300" height="200"%3E%3Crect fill="%23ccc" width="300" height="200"/%3E%3C/svg%3E';
    elements.videoTitle.textContent = videoData.title || '无标题';
    elements.videoAuthor.textContent = videoData.author || '未知作者';
    elements.videoLike.textContent = formatNumber(videoData.like || 0);
    elements.videoComment.textContent = formatNumber(videoData.comment || 0);
    elements.videoShare.textContent = formatNumber(videoData.share || 0);
    elements.videoUrl.value = videoData.video || '';
    elements.audioUrl.value = videoData.audio || '';

    elements.videoInfoSection.style.display = 'block';
}

/**
 * 下载视频
 */
async function downloadVideo() {
    if (!currentVideoData) {
        showMessage('error', '⚠️ 请先解析视频链接');
        return;
    }

    if (isDownloading) {
        showMessage('warning', '⏳ 正在下载中，请稍候');
        return;
    }

    try {
        isDownloading = true;
        elements.downloadBtn.disabled = true;
        elements.progressSection.style.display = 'block';

        // 获取文件名
        const fileName = generateFileName(currentVideoData.title || '抖音视频');
        
        // 下载视频
        showMessage('info', '📥 开始下载视频...');
        elements.progressName.textContent = `下载: ${fileName}.mp4`;
        
        await downloadFile(currentVideoData.video, `${fileName}.mp4`);
        
        // 下载音频（可选）
        if (currentVideoData.audio) {
            showMessage('info', '🎵 开始下载音频...');
            elements.progressName.textContent = `下载: ${fileName}.mp3`;
            await downloadFile(currentVideoData.audio, `${fileName}.mp3`);
        }

        showMessage('success', '✅ 下载完成！');
        addToHistory(currentVideoData);
        
    } catch (error) {
        console.error('下载错误:', error);
        showMessage('error', `❌ 下载失败: ${error.message}`);
    } finally {
        isDownloading = false;
        elements.downloadBtn.disabled = false;
        elements.progressSection.style.display = 'none';
    }
}

/**
 * 下载文件（支持进度条）
 */
async function downloadFile(url, fileName) {
    return new Promise(async (resolve, reject) => {
        try {
            const response = await axios.get(url, {
                responseType: 'blob',
                timeout: CONFIG.TIMEOUT,
                onDownloadProgress: (progressEvent) => {
                    const total = progressEvent.total || 1;
                    const loaded = progressEvent.loaded || 0;
                    const percent = Math.round((loaded / total) * 100);
                    
                    updateProgressBar(percent, loaded, total);
                }
            });

            // 创建 blob 并下载
            const blob = new Blob([response.data], { type: response.headers['content-type'] });
            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = fileName;
            
            // 如果设置了路径，尝试使用 File System Access API
            if (elements.savePath.value && window.showDirectoryPicker) {
                try {
                    await saveFileToPath(blob, fileName);
                } catch (error) {
                    // 回退到浏览器默认下载
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                }
            } else {
                // 使用浏览器默认下载
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }

            window.URL.revokeObjectURL(downloadUrl);
            resolve();

        } catch (error) {
            reject(error);
        }
    });
}

/**
 * 保存文件到指定路径（使用 File System Access API）
 */
async function saveFileToPath(blob, fileName) {
    try {
        const dirHandle = await window.showDirectoryPicker();
        const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        showMessage('success', `💾 文件已保存到: ${fileName}`);
    } catch (error) {
        if (error.name !== 'AbortError') {
            throw error;
        }
    }
}

/**
 * 选择下载路径
 */
async function selectDownloadPath() {
    try {
        const dirHandle = await window.showDirectoryPicker();
        elements.savePath.value = `📁 已选择（${dirHandle.name}）`;
        showMessage('success', `✅ 已选择文件夹: ${dirHandle.name}`);
    } catch (error) {
        if (error.name !== 'AbortError') {
            showMessage('error', '❌ 选择失败');
        }
    }
}

/**
 * 更新进度条
 */
function updateProgressBar(percent, loaded, total) {
    elements.progressPercent.textContent = `${percent}%`;
    elements.progressBar.style.width = `${percent}%`;

    // 计算速度
    if (!window.downloadStartTime) {
        window.downloadStartTime = Date.now();
    }

    const elapsed = (Date.now() - window.downloadStartTime) / 1000;
    const speed = loaded / elapsed / 1024; // KB/s
    elements.progressSpeed.textContent = `速度: ${speed.toFixed(2)} KB/s`;

    // 计算剩余时间
    if (speed > 0) {
        const remaining = (total - loaded) / speed;
        elements.progressTime.textContent = `剩余: ${formatTime(remaining)}`;
    }
}

/**
 * 复制到剪贴板
 */
async function copyToClipboard(text, label) {
    try {
        await navigator.clipboard.writeText(text);
        showMessage('success', `✅ ${label}已复制`);
    } catch (error) {
        // 备选方案
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        showMessage('success', `✅ ${label}已复制`);
    }
}

// ==================== 辅助函数 ====================

/**
 * 显示消息提示
 */
function showMessage(type, text) {
    elements.message.textContent = text;
    elements.message.className = `message show ${type}`;

    setTimeout(() => {
        elements.message.classList.remove('show');
    }, 3000);
}

/**
 * 生成文件名
 */
function generateFileName(title) {
    // 清理标题中的特殊字符
    let cleanTitle = title
        .replace(/[\\/:"*?<>|]/g, '')
        .replace(/\s+/g, '_')
        .substring(0, 50);

    if (!cleanTitle) {
        cleanTitle = `douyin_${Date.now()}`;
    }

    return cleanTitle;
}

/**
 * 格式化数字
 */
function formatNumber(num) {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
}

/**
 * 格式化时间
 */
function formatTime(seconds) {
    if (seconds < 60) {
        return Math.round(seconds) + 's';
    } else if (seconds < 3600) {
        return Math.round(seconds / 60) + 'm';
    } else {
        return Math.round(seconds / 3600) + 'h';
    }
}

/**
 * 延迟函数
 */
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ==================== 下载历史 ====================

/**
 * 添加到历史记录
 */
function addToHistory(videoData) {
    const historyItem = {
        id: Date.now(),
        title: videoData.title,
        author: videoData.author,
        cover: videoData.cover,
        timestamp: new Date().toLocaleString(),
        video: videoData.video,
        audio: videoData.audio,
    };

    downloadHistory.unshift(historyItem);
    // 只保留最近50条
    downloadHistory = downloadHistory.slice(0, 50);
    localStorage.setItem('downloadHistory', JSON.stringify(downloadHistory));
    
    loadDownloadHistory();
}

/**
 * 加载下载历史
 */
function loadDownloadHistory() {
    if (downloadHistory.length === 0) {
        elements.historySection.style.display = 'none';
        return;
    }

    elements.historyList.innerHTML = '';

    downloadHistory.forEach(item => {
        const historyElement = document.createElement('div');
        historyElement.className = 'history-item';
        historyElement.innerHTML = `
            <div class="history-item-icon">📹</div>
            <div class="history-item-info">
                <div class="history-item-title" title="${item.title}">${item.title}</div>
                <div class="history-item-meta">
                    <span>👤 ${item.author}</span> | 
                    <span>⏰ ${item.timestamp}</span>
                </div>
            </div>
            <button class="history-item-btn" onclick="redownloadFromHistory(${item.id})">
                重新下载
            </button>
        `;
        elements.historyList.appendChild(historyElement);
    });

    elements.historySection.style.display = 'block';
}

/**
 * 从历史记录中重新下载
 */
async function redownloadFromHistory(id) {
    const item = downloadHistory.find(h => h.id === id);
    if (item) {
        currentVideoData = item;
        displayVideoInfo(item);
        elements.downloadBtn.disabled = false;
        showMessage('info', '📥 已加载，点击"下载视频"按钮继续');
    }
}

// ==================== 扩展功能 ====================

// 支持 Ctrl+V 粘贴链接
document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        // 在输入框中自动获焦
        if (document.activeElement !== elements.urlInput) {
            elements.urlInput.focus();
        }
    }
});

// 支持回车键解析
elements.urlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        parseLink();
    }
});

console.log('🎵 抖音去水印下载器已加载');
