const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'predictions.json');
const BATCH_DATA_FILE = path.join(__dirname, 'batch_predictions.json');

function readData(file) {
    if (!fs.existsSync(file)) {
        return [];
    }
    const data = fs.readFileSync(file, 'utf8');
    return JSON.parse(data || '[]');
}

function writeData(file, data) {
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function getSoilParams(type) {
    const params = {
        sand: { c: 15, phi: 30, gamma: 18, k: 1e-4 },
        clay: { c: 25, phi: 20, gamma: 20, k: 1e-7 },
        rock: { c: 50, phi: 35, gamma: 26, k: 1e-8 }
    };
    return params[type] || params.clay;
}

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

app.post('/api/predict', (req, res) => {
    const prediction = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        parameters: req.body,
        result: req.body.result || calculateStability(req.body)
    };
    
    const data = readData(DATA_FILE);
    data.push(prediction);
    writeData(DATA_FILE, data);
    
    res.json(prediction);
});

app.post('/api/batch-predict', (req, res) => {
    const { gridData, parameters } = req.body;
    
    const prediction = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        parameters,
        gridData,
        summary: {
            highRisk: gridData.filter(c => c.probability > 60).length,
            mediumRisk: gridData.filter(c => c.probability > 30 && c.probability <= 60).length,
            lowRisk: gridData.filter(c => c.probability <= 30).length,
            avgProbability: (gridData.reduce((sum, c) => sum + c.probability, 0) / gridData.length).toFixed(1),
            avgSafetyFactor: (gridData.reduce((sum, c) => sum + c.safetyFactor, 0) / gridData.length).toFixed(2)
        }
    };
    
    const data = readData(BATCH_DATA_FILE);
    data.push(prediction);
    writeData(BATCH_DATA_FILE, data);
    
    res.json(prediction);
});

app.get('/api/predictions', (req, res) => {
    const data = readData(DATA_FILE);
    res.json(data);
});

app.get('/api/batch-predictions', (req, res) => {
    const data = readData(BATCH_DATA_FILE);
    res.json(data);
});

app.listen(PORT, () => {
    console.log(`🚀 滑坡预测系统服务器已启动!`);
    console.log(`📍 访问地址: http://localhost:${PORT}`);
    console.log(`📁 数据文件: predictions.json, batch_predictions.json`);
});
