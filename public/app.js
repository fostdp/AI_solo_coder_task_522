// 全局变量
const canvas = document.getElementById('slopeCanvas');
const ctx = canvas.getContext('2d');
const mapCanvas = document.getElementById('mapCanvas');
const mapCtx = mapCanvas.getContext('2d');

let currentSlope = 30;
let currentProbability = 0;
let animationId = null;
let isPlaying = true;
let animationTime = 0;
let currentCanvasTab = 'slope';
let uploadedMapImage = null;

// 降雨入渗参数
let groundwaterLevel = 0;
let poreWaterPressure = [];

// 抗滑桩参数
let pileData = {
    enabled: false,
    count: 3,
    diameter: 1.5,
    length: 15,
    position: 50
};

// 区域评估数据
let gridData = [];
let gridSize = 5;

// 计算结果对比
let resultWithoutPiles = null;
let resultWithPiles = null;

// 土质参数
function getSoilParams(type) {
    const params = {
        sand: { c: 15, phi: 30, gamma: 18, k: 1e-4 },
        clay: { c: 25, phi: 20, gamma: 20, k: 1e-7 },
        rock: { c: 50, phi: 35, gamma: 26, k: 1e-8 }
    };
    return params[type] || params.clay;
}

// 初始化雨滴
function initRaindrops() {
    raindrops = [];
    for (let i = 0; i < 80; i++) {
        raindrops.push({
            x: Math.random() * canvas.width,
            y: Math.random() * -200,
            speed: 4 + Math.random() * 4,
            length: 10 + Math.random() * 15
        });
    }
}

// 初始化土壤颗粒
function initSoilParticles() {
    soilParticles = [];
    for (let i = 0; i < 40; i++) {
        soilParticles.push({
            x: 50 + Math.random() * 200,
            y: 200 + Math.random() * 100,
            vx: 0,
            vy: 0,
            size: 3 + Math.random() * 5,
            moving: false
        });
    }
}

// 初始化孔隙水压力网格
function initPoreWaterPressure() {
    poreWaterPressure = [];
    for (let i = 0; i < 20; i++) {
        poreWaterPressure.push({
            x: 50 + i * 20,
            pressure: 0
        });
    }
}

// 绘制坡面
function drawSlope(slopeAngle, soilType, soilDepth) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#87CEEB');
    gradient.addColorStop(0.4, '#87CEEB');
    gradient.addColorStop(0.4, '#90EE90');
    gradient.addColorStop(1, '#228B22');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    const slopeRad = (slopeAngle * Math.PI) / 180;
    const startX = 50;
    const startY = canvas.height - 50;
    const slopeLength = 400;
    
    const endX = startX + slopeLength * Math.cos(slopeRad);
    const endY = startY - slopeLength * Math.sin(slopeRad);
    
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.lineTo(endX, canvas.height);
    ctx.lineTo(startX, canvas.height);
    ctx.closePath();
    
    const soilColor = soilType === 'rock' ? '#696969' : soilType === 'clay' ? '#8B4513' : '#F4A460';
    ctx.fillStyle = soilColor;
    ctx.fill();
    
    const depthScale = soilDepth / 30;
    const waterY = startY - groundwaterLevel * 150 * depthScale;
    
    if (groundwaterLevel > 0.1) {
        ctx.beginPath();
        ctx.moveTo(startX, waterY);
        for (let x = startX; x <= endX; x += 10) {
            const t = (x - startX) / (endX - startX);
            const y = waterY + (endY - startY) * t + Math.sin(x / 20 + animationTime) * 3;
            ctx.lineTo(x, y);
        }
        ctx.lineTo(endX, canvas.height);
        ctx.lineTo(startX, canvas.height);
        ctx.closePath();
        ctx.fillStyle = 'rgba(100, 149, 237, 0.4)';
        ctx.fill();
        
        ctx.strokeStyle = 'rgba(65, 105, 225, 0.6)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(startX, waterY);
        for (let x = startX; x <= endX; x += 10) {
            const t = (x - startX) / (endX - startX);
            const y = waterY + (endY - startY) * t + Math.sin(x / 20 + animationTime) * 3;
            ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
    }
    
    ctx.beginPath();
    ctx.moveTo(startX, startY - 15);
    ctx.lineTo(endX, endY - 15);
    ctx.strokeStyle = '#228B22';
    ctx.lineWidth = 8;
    ctx.stroke();
    
    if (pileData.enabled) {
        drawPiles(startX, startY, endX, endY, slopeRad);
    }
    
    for (let i = 0; i < 8; i++) {
        const t = (i + 0.5) / 8;
        const treeX = startX + (endX - startX) * t;
        const treeY = startY + (endY - startY) * t - 20;
        
        ctx.fillStyle = '#5D4037';
        ctx.fillRect(treeX - 3, treeY, 6, 18);
        ctx.fillStyle = '#2E7D32';
        ctx.beginPath();
        ctx.arc(treeX, treeY - 5, 12, 0, Math.PI * 2);
        ctx.fill();
    }
    
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(startX + 150, startY);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    
    ctx.beginPath();
    ctx.arc(startX, startY, 50, 0, -slopeRad, true);
    ctx.strokeStyle = 'rgba(255, 0, 0, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    ctx.fillStyle = '#000';
    ctx.font = 'bold 14px Arial';
    ctx.fillText(`${slopeAngle}°`, startX + 60, startY - 30);
    
    return { startX, startY, endX, endY, slopeRad };
}

// 绘制抗滑桩
function drawPiles(startX, startY, endX, endY, slopeRad) {
    const pileStartRatio = pileData.position / 100 - 0.15;
    const pileSpacing = 0.3 / (pileData.count);
    
    for (let i = 0; i < pileData.count; i++) {
        const t = pileStartRatio + i * pileSpacing;
        const pileX = startX + (endX - startX) * t;
        const pileY = startY + (endY - startY) * t;
        const pileHeight = (pileData.length / 30) * 100;
        const pileWidth = (pileData.diameter / 3) * 20;
        
        const perpAngle = slopeRad + Math.PI / 2;
        const pileBottomX = pileX + Math.cos(perpAngle) * pileHeight;
        const pileBottomY = pileY + Math.sin(perpAngle) * pileHeight;
        
        ctx.fillStyle = 'rgba(100, 100, 100, 0.3)';
        ctx.beginPath();
        ctx.ellipse(pileX + 5, pileY + 5, pileWidth / 2, pileHeight / 2, -slopeRad, 0, Math.PI * 2);
        ctx.fill();
        
        const pileGradient = ctx.createLinearGradient(pileX - pileWidth / 2, 0, pileX + pileWidth / 2, 0);
        pileGradient.addColorStop(0, '#808080');
        pileGradient.addColorStop(0.3, '#A0A0A0');
        pileGradient.addColorStop(0.7, '#909090');
        pileGradient.addColorStop(1, '#707070');
        
        ctx.fillStyle = pileGradient;
        ctx.beginPath();
        ctx.save();
        ctx.translate(pileX, pileY);
        ctx.rotate(-slopeRad);
        ctx.fillRect(-pileWidth / 2, 0, pileWidth, pileHeight);
        ctx.restore();
        
        ctx.fillStyle = '#D4AF37';
        ctx.beginPath();
        ctx.arc(pileX, pileY, pileWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#B8860B';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}

// 绘制雨滴
function drawRaindrops(rainfall, duration) {
    const intensity = Math.min(rainfall / 100, 1);
    const count = Math.floor(intensity * raindrops.length);
    
    ctx.strokeStyle = 'rgba(100, 149, 237, 0.7)';
    ctx.lineWidth = 2;
    
    for (let i = 0; i < count; i++) {
        const drop = raindrops[i];
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - 2, drop.y + drop.length);
        ctx.stroke();
        
        if (isPlaying) {
            drop.y += drop.speed;
            drop.x -= 0.5;
            
            if (drop.y > canvas.height) {
                drop.y = Math.random() * -100;
                drop.x = Math.random() * canvas.width;
            }
        }
    }
}

// 绘制入渗动画
function drawInfiltrationAnimation(slopeData, rainfall, infiltration) {
    const infiltrationRate = rainfall * infiltration * 0.001;
    groundwaterLevel = Math.min(1, animationTime * infiltrationRate * 0.1);
    
    poreWaterPressure.forEach((point, i) => {
        const t = i / poreWaterPressure.length;
        const baseY = slopeData.startY + (slopeData.endY - slopeData.startY) * t;
        const pressureDepth = groundwaterLevel * 150 * (0.5 + Math.random() * 0.5);
        point.y = baseY + pressureDepth;
        point.pressure = groundwaterLevel * 100 * (0.8 + Math.random() * 0.4);
        
        const pressureColor = `rgba(255, ${Math.max(0, 100 - point.pressure)}, ${Math.max(0, 100 - point.pressure)}, 0.6)`;
        ctx.fillStyle = pressureColor;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 3 + point.pressure / 30, 0, Math.PI * 2);
        ctx.fill();
    });
    
    const arrows = [
        { x: 100, y: 200 },
        { x: 200, y: 180 },
        { x: 300, y: 160 }
    ];
    
    arrows.forEach(arrow => {
        const arrowGradient = ctx.createLinearGradient(arrow.x, arrow.y, arrow.x, arrow.y + 40);
        arrowGradient.addColorStop(0, 'rgba(100, 149, 237, 0.8)');
        arrowGradient.addColorStop(1, 'rgba(100, 149, 237, 0.1)');
        
        ctx.strokeStyle = arrowGradient;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(arrow.x, arrow.y);
        ctx.lineTo(arrow.x, arrow.y + 40);
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(arrow.x - 5, arrow.y + 35);
        ctx.lineTo(arrow.x, arrow.y + 45);
        ctx.lineTo(arrow.x + 5, arrow.y + 35);
        ctx.stroke();
    });
}

// 绘制土壤颗粒
function drawSoilParticles(slopeData, probability) {
    const shouldMove = probability > 30;
    const moveIntensity = probability / 100;
    
    soilParticles.forEach((particle, index) => {
        if (shouldMove || particle.moving) {
            particle.moving = true;
            particle.vx += (0.3 + Math.random()) * moveIntensity;
            particle.vy += (0.2 + Math.random() * 0.3) * moveIntensity;
            particle.x += particle.vx;
            particle.y += particle.vy;
            
            const slopeY = slopeData.startY + ((particle.x - slopeData.startX) / (slopeData.endX - slopeData.startX)) * (slopeData.endY - slopeData.startY);
            
            if (particle.y > slopeY + 80 || particle.x > slopeData.endX) {
                particle.x = slopeData.startX + Math.random() * 100;
                particle.y = slopeData.startY - 30 - Math.random() * 50;
                particle.vx = 0;
                particle.vy = 0;
                particle.moving = false;
            }
        }
        
        ctx.fillStyle = `rgba(101, 67, 33, ${0.6 + Math.random() * 0.4})`;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
    });
}

// 绘制入渗模拟视图
function drawInfiltrationView() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const bgGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bgGradient.addColorStop(0, '#1a1a2e');
    bgGradient.addColorStop(1, '#16213e');
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    const soilLayers = [
        { y: 100, height: 100, color: '#5D4037', name: '表层土' },
        { y: 200, height: 100, color: '#4E342E', name: '深层土' },
        { y: 300, height: 100, color: '#3E2723', name: '基岩' }
    ];
    
    soilLayers.forEach(layer => {
        ctx.fillStyle = layer.color;
        ctx.fillRect(50, layer.y, 400, layer.height);
        
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.font = '12px Arial';
        ctx.fillText(layer.name, 60, layer.y + 20);
    });
    
    const waterTableY = 150 + groundwaterLevel * 150;
    ctx.beginPath();
    ctx.moveTo(50, waterTableY);
    for (let x = 50; x <= 450; x += 5) {
        ctx.lineTo(x, waterTableY + Math.sin(x / 30 + animationTime * 2) * 3);
    }
    ctx.strokeStyle = '#4FC3F7';
    ctx.lineWidth = 3;
    ctx.stroke();
    
    ctx.fillStyle = 'rgba(79, 195, 247, 0.3)';
    ctx.fillRect(50, waterTableY, 400, 400 - waterTableY);
    
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '12px Arial';
    ctx.fillText('地下水位', 400, waterTableY - 10);
    
    for (let i = 0; i < 10; i++) {
        const dropX = 80 + i * 40;
        const dropStartY = 80 + Math.sin(animationTime * 3 + i) * 10;
        const dropProgress = (Math.sin(animationTime * 2 + i * 0.5) + 1) / 2;
        const dropY = dropStartY + dropProgress * (waterTableY - dropStartY);
        
        const opacity = 1 - dropProgress * 0.5;
        ctx.fillStyle = `rgba(79, 195, 247, ${opacity})`;
        ctx.beginPath();
        ctx.arc(dropX, dropY, 4, 0, Math.PI * 2);
        ctx.fill();
    }
    
    for (let i = 0; i < 15; i++) {
        const px = 70 + Math.random() * 360;
        const py = waterTableY + 20 + Math.random() * 80;
        const pressure = groundwaterLevel * (50 + Math.random() * 50);
        const pressureColor = pressure > 60 ? `rgba(255, 87, 34, ${pressure / 100})` : 
                              pressure > 30 ? `rgba(255, 152, 0, ${pressure / 100})` :
                              `rgba(76, 175, 80, ${pressure / 100})`;
        
        ctx.fillStyle = pressureColor;
        ctx.beginPath();
        ctx.arc(px, py, 3 + pressure / 20, 0, Math.PI * 2);
        ctx.fill();
    }
    
    ctx.fillStyle = 'white';
    ctx.font = 'bold 14px Arial';
    ctx.fillText(`地下水位: ${(groundwaterLevel * 100).toFixed(0)}%`, 60, 30);
    ctx.fillText(`孔隙水压力: ${(groundwaterLevel * 80).toFixed(1)} kPa`, 60, 55);
}

// 绘制方案对比视图
function drawComparisonView() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 0);
    ctx.lineTo(canvas.width / 2, canvas.height);
    ctx.stroke();
    
    ctx.fillStyle = '#333';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('治理前 (无抗滑桩)', canvas.width / 4, 30);
    ctx.fillText('治理后 (有抗滑桩)', 3 * canvas.width / 4, 30);
    ctx.textAlign = 'left';
    
    drawMiniSlope(50, 60, canvas.width / 2 - 70, 200, false);
    drawMiniSlope(canvas.width / 2 + 20, 60, canvas.width / 2 - 70, 200, true);
    
    if (resultWithoutPiles && resultWithPiles) {
        const barWidth = 80;
        const barMaxHeight = 100;
        const barY = 320;
        
        const prob1 = parseFloat(resultWithoutPiles.result.probability);
        const prob2 = parseFloat(resultWithPiles.result.probability);
        const maxProb = Math.max(prob1, prob2, 10);
        
        const barHeight1 = (prob1 / maxProb) * barMaxHeight;
        const barHeight2 = (prob2 / maxProb) * barMaxHeight;
        
        const bar1X = canvas.width / 4 - barWidth / 2;
        const bar2X = 3 * canvas.width / 4 - barWidth / 2;
        
        ctx.fillStyle = prob1 > 60 ? '#e74c3c' : prob1 > 30 ? '#f39c12' : '#27ae60';
        ctx.fillRect(bar1X, barY - barHeight1, barWidth, barHeight1);
        
        ctx.fillStyle = prob2 > 60 ? '#e74c3c' : prob2 > 30 ? '#f39c12' : '#27ae60';
        ctx.fillRect(bar2X, barY - barHeight2, barWidth, barHeight2);
        
        ctx.fillStyle = '#333';
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(`${prob1.toFixed(1)}%`, canvas.width / 4, barY + 25);
        ctx.fillText(`${prob2.toFixed(1)}%`, 3 * canvas.width / 4, barY + 25);
        ctx.fillText('滑坡概率', canvas.width / 2, barY + 45);
        
        const improvement = ((prob1 - prob2) / prob1 * 100).toFixed(1);
        ctx.fillStyle = '#27ae60';
        ctx.font = 'bold 16px Arial';
        ctx.fillText(`风险降低: ${improvement}%`, canvas.width / 2, barY + 70);
    }
}

function drawMiniSlope(x, y, width, height, withPiles) {
    const slopeRad = (currentSlope * Math.PI) / 180;
    const startX = x + 20;
    const startY = y + height - 30;
    const slopeLength = width - 40;
    
    const endX = startX + slopeLength * Math.cos(slopeRad);
    const endY = startY - slopeLength * Math.sin(slopeRad);
    
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.lineTo(endX, y + height);
    ctx.lineTo(startX, y + height);
    ctx.closePath();
    ctx.fillStyle = '#8B4513';
    ctx.fill();
    
    ctx.strokeStyle = '#228B22';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(startX, startY - 10);
    ctx.lineTo(endX, endY - 10);
    ctx.stroke();
    
    if (withPiles) {
        for (let i = 0; i < 3; i++) {
            const t = 0.3 + i * 0.2;
            const pileX = startX + (endX - startX) * t;
            const pileY = startY + (endY - startY) * t;
            
            ctx.fillStyle = '#808080';
            ctx.fillRect(pileX - 5, pileY, 10, 40);
            ctx.fillStyle = '#D4AF37';
            ctx.beginPath();
            ctx.arc(pileX, pileY, 6, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

// 绘制区域风险地图
function drawRegionalMap() {
    mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);
    
    if (uploadedMapImage) {
        mapCtx.drawImage(uploadedMapImage, 0, 0, mapCanvas.width, mapCanvas.height);
    } else {
        const mapGradient = mapCtx.createLinearGradient(0, 0, mapCanvas.width, mapCanvas.height);
        mapGradient.addColorStop(0, '#90EE90');
        mapGradient.addColorStop(0.5, '#8FBC8F');
        mapGradient.addColorStop(1, '#228B22');
        mapCtx.fillStyle = mapGradient;
        mapCtx.fillRect(0, 0, mapCanvas.width, mapCanvas.height);
        
        mapCtx.fillStyle = '#6B8E6B';
        for (let i = 0; i < 5; i++) {
            mapCtx.beginPath();
            mapCtx.ellipse(
                100 + i * 100,
                150 + Math.sin(i) * 50,
                60 + Math.random() * 40,
                30 + Math.random() * 20,
                Math.random() * 0.5,
                0, Math.PI * 2
            );
            mapCtx.fill();
        }
    }
    
    if (gridData.length > 0) {
        const cellWidth = mapCanvas.width / gridSize;
        const cellHeight = mapCanvas.height / gridSize;
        
        gridData.forEach((cell, index) => {
            const col = index % gridSize;
            const row = Math.floor(index / gridSize);
            
            let color;
            if (cell.probability > 60) {
                color = 'rgba(231, 76, 60, 0.7)';
            } else if (cell.probability > 30) {
                color = 'rgba(243, 156, 18, 0.7)';
            } else {
                color = 'rgba(39, 174, 96, 0.7)';
            }
            
            mapCtx.fillStyle = color;
            mapCtx.fillRect(col * cellWidth, row * cellHeight, cellWidth, cellHeight);
            
            mapCtx.strokeStyle = 'rgba(0,0,0,0.3)';
            mapCtx.lineWidth = 1;
            mapCtx.strokeRect(col * cellWidth, row * cellHeight, cellWidth, cellHeight);
            
            mapCtx.fillStyle = 'white';
            mapCtx.font = 'bold 12px Arial';
            mapCtx.textAlign = 'center';
            mapCtx.fillText(`${cell.probability.toFixed(0)}%`, col * cellWidth + cellWidth / 2, row * cellHeight + cellHeight / 2 + 4);
        });
    } else {
        const cellWidth = mapCanvas.width / gridSize;
        const cellHeight = mapCanvas.height / gridSize;
        
        mapCtx.strokeStyle = 'rgba(0,0,0,0.2)';
        mapCtx.lineWidth = 1;
        
        for (let i = 0; i <= gridSize; i++) {
            mapCtx.beginPath();
            mapCtx.moveTo(i * cellWidth, 0);
            mapCtx.lineTo(i * cellWidth, mapCanvas.height);
            mapCtx.stroke();
            
            mapCtx.beginPath();
            mapCtx.moveTo(0, i * cellHeight);
            mapCtx.lineTo(mapCanvas.width, i * cellHeight);
            mapCtx.stroke();
        }
    }
}

// 主动画循环
function animate() {
    if (isPlaying) {
        animationTime += 0.02;
    }
    
    const slope = parseInt(document.getElementById('slope').value);
    const soilType = document.getElementById('soilType').value;
    const soilDepth = parseInt(document.getElementById('soilDepth').value);
    const rainfall = parseInt(document.getElementById('rainfall').value);
    const infiltration = parseFloat(document.getElementById('infiltration').value);
    
    if (currentCanvasTab === 'slope') {
        const slopeData = drawSlope(slope, soilType, soilDepth);
        drawRaindrops(rainfall, animationTime);
        drawInfiltrationAnimation(slopeData, rainfall, infiltration);
        drawSoilParticles(slopeData, currentProbability);
    } else if (currentCanvasTab === 'infiltration') {
        drawInfiltrationView();
        drawRaindrops(rainfall, animationTime);
    } else if (currentCanvasTab === 'comparison') {
        drawComparisonView();
    }
    
    animationId = requestAnimationFrame(animate);
}

// 计算滑坡稳定性
function calculateStability(params) {
    const { slope, soilType, rainfall, rainDuration, infiltration, soilDepth, withPiles, pileParams } = params;
    const soil = getSoilParams(soilType);
    
    const slopeRad = (slope * Math.PI) / 180;
    const effectiveRainfall = rainfall * infiltration * Math.min(rainDuration / 24, 1);
    const groundwaterRatio = Math.min(effectiveRainfall / 200, 0.8);
    const u = 10 * groundwaterRatio;
    const weight = soil.gamma * soilDepth;
    const normalStress = weight * Math.cos(slopeRad) * Math.cos(slopeRad);
    const effectiveNormalStress = Math.max(0, normalStress - u);
    const shearStress = weight * Math.sin(slopeRad) * Math.cos(slopeRad);
    const shearStrength = soil.c + effectiveNormalStress * Math.tan((soil.phi * Math.PI) / 180);
    
    let fos = shearStrength / shearStress;
    let pileResistance = 0;
    
    if (withPiles && pileParams) {
        const pileStrength = 30000;
        pileResistance = (pileParams.count * pileParams.diameter * pileParams.length * pileStrength) / (100000 * soilDepth);
        fos += pileResistance * 0.5;
    }
    
    const probability = Math.max(0, Math.min(100, (1 - Math.min(fos, 2) / 2) * 100));
    
    return {
        safetyFactor: fos.toFixed(3),
        probability: probability.toFixed(1),
        groundwaterLevel: (groundwaterRatio * 100).toFixed(1),
        pileContribution: pileResistance.toFixed(3)
    };
}

// 更新结果显示
function updateResultDisplay(result, divId) {
    const resultDiv = document.getElementById(divId);
    const probability = parseFloat(result.probability);
    
    let riskClass = 'risk-low';
    let riskText = '低风险';
    if (probability > 60) {
        riskClass = 'risk-high';
        riskText = '高风险';
    } else if (probability > 30) {
        riskClass = 'risk-medium';
        riskText = '中等风险';
    }
    
    resultDiv.innerHTML = `
        <div class="result-item ${riskClass}">
            <h3>⚠️ 滑坡风险等级</h3>
            <div class="value">${riskText}</div>
        </div>
        <div class="result-item">
            <h3>📊 稳定性系数 (FOS)</h3>
            <div class="value">${result.safetyFactor}</div>
        </div>
        <div class="result-item ${riskClass}">
            <h3>🎯 滑坡概率</h3>
            <div class="value">${result.probability}<span class="unit">%</span></div>
        </div>
        <div class="result-item">
            <h3>💧 地下水位</h3>
            <div class="value">${result.groundwaterLevel}<span class="unit">%</span></div>
        </div>
    `;
}

// 更新对比结果
function updateComparisonDisplay() {
    if (!resultWithoutPiles || !resultWithPiles) return;
    
    const comparisonDiv = document.getElementById('comparisonResult');
    comparisonDiv.style.display = 'block';
    
    const fos1 = parseFloat(resultWithoutPiles.result.safetyFactor);
    const fos2 = parseFloat(resultWithPiles.result.safetyFactor);
    const prob1 = parseFloat(resultWithoutPiles.result.probability);
    const prob2 = parseFloat(resultWithPiles.result.probability);
    
    const fosImprovement = ((fos2 - fos1) / fos1 * 100).toFixed(1);
    const probReduction = ((prob1 - prob2) / prob1 * 100).toFixed(1);
    
    document.getElementById('comparisonData').innerHTML = `
        <div class="comparison-row comparison-header">
            <span>指标</span>
            <span>治理前</span>
            <span>治理后</span>
        </div>
        <div class="comparison-row">
            <span>稳定性系数</span>
            <span>${fos1.toFixed(2)}</span>
            <span>${fos2.toFixed(2)} <span class="improvement-positive">(+${fosImprovement}%)</span></span>
        </div>
        <div class="comparison-row">
            <span>滑坡概率</span>
            <span>${prob1.toFixed(1)}%</span>
            <span>${prob2.toFixed(1)}% <span class="improvement-positive">(-${probReduction}%)</span></span>
        </div>
    `;
}

// 批量评估
function performBatchEvaluation() {
    const regionalSoil = document.getElementById('regionalSoil').value;
    const regionalRain = parseInt(document.getElementById('regionalRain').value);
    
    gridData = [];
    
    for (let i = 0; i < gridSize * gridSize; i++) {
        const slopeVariation = 15 + Math.random() * 30;
        let soilType;
        
        if (regionalSoil === 'mixed') {
            const types = ['sand', 'clay', 'rock'];
            soilType = types[Math.floor(Math.random() * 3)];
        } else {
            soilType = regionalSoil;
        }
        
        const result = calculateStability({
            slope: slopeVariation,
            soilType: soilType,
            rainfall: regionalRain,
            rainDuration: 24,
            infiltration: 0.5,
            soilDepth: 15,
            withPiles: false
        });
        
        gridData.push({
            slope: slopeVariation,
            soilType: soilType,
            probability: parseFloat(result.probability),
            safetyFactor: parseFloat(result.safetyFactor)
        });
    }
    
    drawRegionalMap();
    updateBatchResults();
}

// 更新批量评估结果
function updateBatchResults() {
    const batchResultDiv = document.getElementById('batchResult');
    const batchStatsDiv = document.getElementById('batchStats');
    
    let highRisk = 0, mediumRisk = 0, lowRisk = 0;
    let totalProb = 0, totalFos = 0;
    
    gridData.forEach(cell => {
        totalProb += cell.probability;
        totalFos += cell.safetyFactor;
        if (cell.probability > 60) highRisk++;
        else if (cell.probability > 30) mediumRisk++;
        else lowRisk++;
    });
    
    const avgProb = (totalProb / gridData.length).toFixed(1);
    const avgFos = (totalFos / gridData.length).toFixed(2);
    
    batchResultDiv.innerHTML = `
        <div class="result-item risk-high">
            <h3>🔴 高风险区域</h3>
            <div class="value">${highRisk}<span class="unit">个</span></div>
        </div>
        <div class="result-item risk-medium">
            <h3>🟡 中风险区域</h3>
            <div class="value">${mediumRisk}<span class="unit">个</span></div>
        </div>
        <div class="result-item risk-low">
            <h3>🟢 低风险区域</h3>
            <div class="value">${lowRisk}<span class="unit">个</span></div>
        </div>
    `;
    
    batchStatsDiv.innerHTML = `
        <div class="batch-summary">
            <h4>📊 统计摘要</h4>
            <p>平均滑坡概率: <strong>${avgProb}%</strong></p>
            <p>平均稳定性系数: <strong>${avgFos}</strong></p>
            <p>总评估单元: <strong>${gridData.length}</strong></p>
        </div>
    `;
}

// 事件监听器设置
function setupEventListeners() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(btn.dataset.tab + '-tab').classList.add('active');
            
            if (btn.dataset.tab === 'regional') {
                drawRegionalMap();
            }
        });
    });
    
    document.querySelectorAll('.canvas-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.canvas-tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentCanvasTab = btn.dataset.canvas;
        });
    });
    
    const sliderParams = [
        { id: 'slope', display: 'slopeValue', callback: v => currentSlope = parseInt(v) },
        { id: 'soilDepth', display: 'soilDepthValue' },
        { id: 'rainfall', display: 'rainfallValue' },
        { id: 'rainDuration', display: 'rainDurationValue' },
        { id: 'infiltration', display: 'infiltrationValue' },
        { id: 'pileCount', display: 'pileCountValue', callback: v => pileData.count = parseInt(v) },
        { id: 'pileDiameter', display: 'pileDiameterValue', callback: v => pileData.diameter = parseFloat(v) },
        { id: 'pileLength', display: 'pileLengthValue', callback: v => pileData.length = parseInt(v) },
        { id: 'pilePosition', display: 'pilePositionValue', callback: v => pileData.position = parseInt(v) },
        { id: 'gridSize', display: 'gridSizeValue', callback: v => { gridSize = parseInt(v); gridData = []; drawRegionalMap(); } }
    ];
    
    sliderParams.forEach(param => {
        const slider = document.getElementById(param.id);
        if (slider) {
            slider.addEventListener('input', (e) => {
                document.getElementById(param.display).textContent = e.target.value;
                if (param.callback) param.callback(e.target.value);
            });
        }
    });
    
    document.getElementById('enablePiles').addEventListener('change', (e) => {
        pileData.enabled = e.target.checked;
        document.getElementById('pileParams').style.display = e.target.checked ? 'block' : 'none';
    });
    
    document.getElementById('predictionForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const params = {
            slope: parseInt(document.getElementById('slope').value),
            soilType: document.getElementById('soilType').value,
            soilDepth: parseInt(document.getElementById('soilDepth').value),
            rainfall: parseInt(document.getElementById('rainfall').value),
            rainDuration: parseInt(document.getElementById('rainDuration').value),
            infiltration: parseFloat(document.getElementById('infiltration').value),
            withPiles: pileData.enabled,
            pileParams: pileData
        };
        
        const result = calculateStability(params);
        currentProbability = parseFloat(result.probability);
        
        resultWithPiles = {
            parameters: params,
            result: result
        };
        
        updateResultDisplay(result, 'result');
        
        try {
            await fetch('/api/predict', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...params, result })
            });
        } catch (error) {
            console.log('Backend not available, running in client-only mode');
        }
    });
    
    document.getElementById('compareBtn').addEventListener('click', async (e) => {
        e.preventDefault();
        
        const baseParams = {
            slope: parseInt(document.getElementById('slope').value),
            soilType: document.getElementById('soilType').value,
            soilDepth: parseInt(document.getElementById('soilDepth').value),
            rainfall: parseInt(document.getElementById('rainfall').value),
            rainDuration: parseInt(document.getElementById('rainDuration').value),
            infiltration: parseFloat(document.getElementById('infiltration').value),
            withPiles: false
        };
        
        resultWithoutPiles = {
            parameters: { ...baseParams },
            result: calculateStability(baseParams)
        };
        
        const paramsWithPiles = {
            ...baseParams,
            withPiles: true,
            pileParams: pileData
        };
        
        resultWithPiles = {
            parameters: paramsWithPiles,
            result: calculateStability(paramsWithPiles)
        };
        
        currentProbability = parseFloat(resultWithPiles.result.probability);
        
        updateResultDisplay(resultWithPiles.result, 'result');
        updateComparisonDisplay();
    });
    
    document.getElementById('playAnimation').addEventListener('click', () => { isPlaying = true; });
    document.getElementById('pauseAnimation').addEventListener('click', () => { isPlaying = false; });
    document.getElementById('resetAnimation').addEventListener('click', () => { animationTime = 0; groundwaterLevel = 0; });
    
    document.getElementById('batchEvaluateBtn').addEventListener('click', performBatchEvaluation);
    
    document.getElementById('mapUpload').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    uploadedMapImage = img;
                    drawRegionalMap();
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        }
    });
    
    document.getElementById('exportReportBtn').addEventListener('click', () => {
        if (gridData.length === 0) {
            alert('请先进行批量评估');
            return;
        }
        
        let report = '滑坡地质灾害区域评估报告\n';
        report += '=' .repeat(40) + '\n\n';
        report += `评估时间: ${new Date().toLocaleString()}\n`;
        report += `网格大小: ${gridSize} x ${gridSize}\n`;
        report += `区域降雨量: ${document.getElementById('regionalRain').value} mm\n\n`;
        report += '评估结果:\n';
        
        let highRisk = 0, mediumRisk = 0, lowRisk = 0;
        gridData.forEach((cell, index) => {
            if (cell.probability > 60) highRisk++;
            else if (cell.probability > 30) mediumRisk++;
            else lowRisk++;
        });
        
        report += `高风险区域: ${highRisk} 个\n`;
        report += `中风险区域: ${mediumRisk} 个\n`;
        report += `低风险区域: ${lowRisk} 个\n\n`;
        report += '详细网格数据:\n';
        
        gridData.forEach((cell, index) => {
            const soilName = cell.soilType === 'sand' ? '砂土' : cell.soilType === 'clay' ? '黏土' : '岩石';
            report += `网格 ${index + 1}: 坡度=${cell.slope.toFixed(1)}°, 土质=${soilName}, 概率=${cell.probability.toFixed(1)}%\n`;
        });
        
        const blob = new Blob([report], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '滑坡评估报告.txt';
        a.click();
        URL.revokeObjectURL(url);
    });
}

// 初始化
initRaindrops();
initSoilParticles();
initPoreWaterPressure();
setupEventListeners();
animate();
drawRegionalMap();
