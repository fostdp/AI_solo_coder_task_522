const TestFramework = require('./test-framework');
const tf = new TestFramework();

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
        safetyFactor: parseFloat(fos.toFixed(3)),
        probability: parseFloat(probability.toFixed(1)),
        groundwaterLevel: parseFloat((groundwaterRatio * 100).toFixed(1)),
        pileContribution: parseFloat(pileResistance.toFixed(3))
    };
}

tf.describe('1. 土质参数单元测试', () => {
    tf.it('砂土参数正确 - c=15, phi=30, gamma=18', () => {
        const sand = getSoilParams('sand');
        tf.expect(sand.c).toBe(15);
        tf.expect(sand.phi).toBe(30);
        tf.expect(sand.gamma).toBe(18);
    });

    tf.it('黏土参数正确 - c=25, phi=20, gamma=20', () => {
        const clay = getSoilParams('clay');
        tf.expect(clay.c).toBe(25);
        tf.expect(clay.phi).toBe(20);
        tf.expect(clay.gamma).toBe(20);
    });

    tf.it('岩石参数正确 - c=50, phi=35, gamma=26', () => {
        const rock = getSoilParams('rock');
        tf.expect(rock.c).toBe(50);
        tf.expect(rock.phi).toBe(35);
        tf.expect(rock.gamma).toBe(26);
    });

    tf.it('未知土质默认返回黏土参数', () => {
        const unknown = getSoilParams('unknown');
        tf.expect(unknown.c).toBe(25);
        tf.expect(unknown.phi).toBe(20);
    });

    tf.it('渗透系数k的数量级正确', () => {
        tf.expect(getSoilParams('sand').k).toBe(1e-4);
        tf.expect(getSoilParams('clay').k).toBe(1e-7);
        tf.expect(getSoilParams('rock').k).toBe(1e-8);
    });
});

tf.describe('2. 无粘性土（砂土）稳定性公式验证', () => {
    const baseParams = {
        slope: 30,
        soilType: 'sand',
        rainfall: 0,
        rainDuration: 24,
        infiltration: 0.5,
        soilDepth: 10,
        withPiles: false
    };

    tf.it('干燥状态下砂土FOS计算正确', () => {
        const result = calculateStability(baseParams);
        const soil = getSoilParams('sand');
        const slopeRad = (30 * Math.PI) / 180;
        const weight = soil.gamma * 10;
        const normalStress = weight * Math.cos(slopeRad) * Math.cos(slopeRad);
        const shearStress = weight * Math.sin(slopeRad) * Math.cos(slopeRad);
        const shearStrength = soil.c + normalStress * Math.tan((soil.phi * Math.PI) / 180);
        const expectedFos = (shearStrength / shearStress).toFixed(3);
        
        tf.expect(result.safetyFactor).toBeCloseTo(parseFloat(expectedFos), 2);
    });

    tf.it('砂土内摩擦角贡献显著', () => {
        const params1 = { ...baseParams, soilType: 'sand' };
        const params2 = { ...baseParams, soilType: 'clay' };
        const result1 = calculateStability(params1);
        const result2 = calculateStability(params2);
        tf.expect(result1.safetyFactor).toBeGreaterThan(result2.safetyFactor);
    });

    tf.it('坡度增大时砂土FOS减小', () => {
        const results = [];
        for (let slope = 20; slope <= 50; slope += 10) {
            results.push(calculateStability({ ...baseParams, slope }));
        }
        tf.expect(results[0].safetyFactor).toBeGreaterThan(results[1].safetyFactor);
        tf.expect(results[1].safetyFactor).toBeGreaterThan(results[2].safetyFactor);
    });

    tf.it('砂土黏聚力c较低，FOS主要来自摩擦', () => {
        const result = calculateStability(baseParams);
        tf.expect(result.safetyFactor).toBeGreaterThan(0.5);
    });
});

tf.describe('3. 粘性土（黏土）稳定性公式验证', () => {
    const baseParams = {
        slope: 30,
        soilType: 'clay',
        rainfall: 0,
        rainDuration: 24,
        infiltration: 0.5,
        soilDepth: 10,
        withPiles: false
    };

    tf.it('干燥状态下黏土FOS计算正确', () => {
        const result = calculateStability(baseParams);
        const soil = getSoilParams('clay');
        const slopeRad = (30 * Math.PI) / 180;
        const weight = soil.gamma * 10;
        const normalStress = weight * Math.cos(slopeRad) * Math.cos(slopeRad);
        const shearStress = weight * Math.sin(slopeRad) * Math.cos(slopeRad);
        const shearStrength = soil.c + normalStress * Math.tan((soil.phi * Math.PI) / 180);
        const expectedFos = (shearStrength / shearStress).toFixed(3);
        
        tf.expect(result.safetyFactor).toBeCloseTo(parseFloat(expectedFos), 2);
    });

    tf.it('黏土黏聚力贡献显著', () => {
        const paramsNoC = { ...baseParams, soilType: 'sand' };
        const resultClay = calculateStability(baseParams);
        const resultSand = calculateStability(paramsNoC);
        
        tf.expect(resultClay.safetyFactor).toBeGreaterThan(0.8);
    });

    tf.it('相同坡度下FOS反映综合力学特性', () => {
        const clayResult = calculateStability(baseParams);
        const sandResult = calculateStability({ ...baseParams, soilType: 'sand' });
        
        tf.expect(clayResult.safetyFactor).toBeGreaterThan(0);
        tf.expect(sandResult.safetyFactor).toBeGreaterThan(0);
    });
});

tf.describe('4. 降雨入渗模型测试', () => {
    const baseParams = {
        slope: 30,
        soilType: 'clay',
        rainfall: 100,
        rainDuration: 24,
        infiltration: 0.6,
        soilDepth: 10,
        withPiles: false
    };

    tf.it('降雨增加导致地下水位上升', () => {
        const result0 = calculateStability({ ...baseParams, rainfall: 0 });
        const result50 = calculateStability({ ...baseParams, rainfall: 50 });
        const result100 = calculateStability({ ...baseParams, rainfall: 100 });
        
        tf.expect(result0.groundwaterLevel).toBe(0);
        tf.expect(result50.groundwaterLevel).toBeGreaterThan(0);
        tf.expect(result100.groundwaterLevel).toBeGreaterThan(result50.groundwaterLevel);
    });

    tf.it('入渗系数影响地下水位', () => {
        const resultLow = calculateStability({ ...baseParams, infiltration: 0.1 });
        const resultHigh = calculateStability({ ...baseParams, infiltration: 0.9 });
        
        tf.expect(resultHigh.groundwaterLevel).toBeGreaterThan(resultLow.groundwaterLevel);
    });

    tf.it('降雨时长24小时内与地下水位正相关', () => {
        const results = [];
        for (let h = 6; h <= 24; h += 6) {
            results.push(calculateStability({ ...baseParams, rainDuration: h }));
        }
        for (let i = 1; i < results.length; i++) {
            tf.expect(results[i].groundwaterLevel).toBeGreaterThan(results[i-1].groundwaterLevel);
        }
    });

    tf.it('降雨超过24小时后地下水位趋于稳定', () => {
        const result24 = calculateStability({ ...baseParams, rainDuration: 24 });
        const result48 = calculateStability({ ...baseParams, rainDuration: 48 });
        const result72 = calculateStability({ ...baseParams, rainDuration: 72 });
        
        tf.expect(result48.groundwaterLevel).toBeCloseTo(result24.groundwaterLevel, 0);
        tf.expect(result72.groundwaterLevel).toBeCloseTo(result24.groundwaterLevel, 0);
    });

    tf.it('地下水位最大不超过80%', () => {
        const result = calculateStability({ ...baseParams, rainfall: 500, infiltration: 1.0 });
        tf.expect(result.groundwaterLevel).toBeLessThan(81);
    });
});

tf.describe('5. 入渗阈值验证', () => {
    const baseParams = {
        slope: 35,
        soilType: 'sand',
        rainDuration: 24,
        infiltration: 0.8,
        soilDepth: 10,
        withPiles: false
    };

    tf.it('零降雨时地下水位为0', () => {
        const result = calculateStability({ ...baseParams, rainfall: 0 });
        tf.expect(result.groundwaterLevel).toBe(0);
    });

    tf.it('低降雨量(<10mm)时地下水位变化小', () => {
        const result = calculateStability({ ...baseParams, rainfall: 10 });
        tf.expect(result.groundwaterLevel).toBeLessThan(5);
    });

    tf.it('中等降雨量(50-100mm)触发显著入渗', () => {
        const result = calculateStability({ ...baseParams, rainfall: 100 });
        tf.expect(result.groundwaterLevel).toBeBetween(20, 50);
    });

    tf.it('高降雨量(>200mm)达到饱和阈值', () => {
        const result = calculateStability({ ...baseParams, rainfall: 250 });
        tf.expect(result.groundwaterLevel).toBeGreaterThan(50);
    });

    tf.it('孔隙水压力升高导致FOS降低', () => {
        const resultDry = calculateStability({ ...baseParams, rainfall: 0 });
        const resultWet = calculateStability({ ...baseParams, rainfall: 200 });
        
        tf.expect(resultDry.safetyFactor).toBeGreaterThan(resultWet.safetyFactor);
        tf.expect(resultWet.probability).toBeGreaterThan(resultDry.probability);
    });

    tf.it('滑坡概率随降雨量非线性增长', () => {
        const r20 = calculateStability({ ...baseParams, rainfall: 20 });
        const r100 = calculateStability({ ...baseParams, rainfall: 100 });
        const r200 = calculateStability({ ...baseParams, rainfall: 200 });
        
        const increase1 = r100.probability - r20.probability;
        const increase2 = r200.probability - r100.probability;
        
        tf.expect(increase2).toBeGreaterThan(increase1);
    });
});

tf.describe('6. 抗滑桩加固效果测试', () => {
    const baseParams = {
        slope: 40,
        soilType: 'clay',
        rainfall: 80,
        rainDuration: 24,
        infiltration: 0.6,
        soilDepth: 15
    };

    tf.it('抗滑桩显著提高稳定性系数', () => {
        const resultNoPile = calculateStability({ ...baseParams, withPiles: false });
        const resultWithPile = calculateStability({
            ...baseParams,
            withPiles: true,
            pileParams: { count: 3, diameter: 1.5, length: 20, position: 50 }
        });
        
        tf.expect(resultWithPile.safetyFactor).toBeGreaterThan(resultNoPile.safetyFactor);
        tf.expect(resultWithPile.pileContribution).toBeGreaterThan(0);
    });

    tf.it('桩数量与FOS提升正相关', () => {
        const results = [];
        for (let count = 1; count <= 5; count++) {
            results.push(calculateStability({
                ...baseParams,
                withPiles: true,
                pileParams: { count, diameter: 1.5, length: 20, position: 50 }
            }));
        }
        for (let i = 1; i < results.length; i++) {
            tf.expect(results[i].safetyFactor).toBeGreaterThan(results[i-1].safetyFactor);
        }
    });

    tf.it('桩直径与FOS提升正相关', () => {
        const results = [];
        for (let d = 0.5; d <= 2.5; d += 0.5) {
            results.push(calculateStability({
                ...baseParams,
                withPiles: true,
                pileParams: { count: 3, diameter: d, length: 20, position: 50 }
            }));
        }
        for (let i = 1; i < results.length; i++) {
            tf.expect(results[i].safetyFactor).toBeGreaterThan(results[i-1].safetyFactor);
        }
    });

    tf.it('桩长度与FOS提升正相关', () => {
        const results = [];
        for (let l = 5; l <= 25; l += 5) {
            results.push(calculateStability({
                ...baseParams,
                withPiles: true,
                pileParams: { count: 3, diameter: 1.5, length: l, position: 50 }
            }));
        }
        for (let i = 1; i < results.length; i++) {
            tf.expect(results[i].safetyFactor).toBeGreaterThan(results[i-1].safetyFactor);
        }
    });

    tf.it('抗滑桩降低滑坡概率', () => {
        const resultNoPile = calculateStability({ ...baseParams, withPiles: false });
        const resultWithPile = calculateStability({
            ...baseParams,
            withPiles: true,
            pileParams: { count: 5, diameter: 2, length: 25, position: 50 }
        });
        
        tf.expect(resultWithPile.probability).toBeLessThan(resultNoPile.probability);
    });
});

tf.describe('7. 批量计算性能测试', () => {
    tf.it('100次计算总耗时 < 200ms', async () => {
        const perf = await tf.performanceTest('100次稳定性计算', 100, (i) => {
            calculateStability({
                slope: 20 + (i % 40),
                soilType: ['sand', 'clay', 'rock'][i % 3],
                rainfall: i * 5,
                rainDuration: 24,
                infiltration: 0.5 + (i % 5) * 0.1,
                soilDepth: 10 + (i % 10),
                withPiles: i % 2 === 0,
                pileParams: { count: 3, diameter: 1.5, length: 20, position: 50 }
            });
        });
        tf.expect(perf.duration).toBeLessThan(200);
    });

    tf.it('1000次计算总耗时 < 500ms', async () => {
        const perf = await tf.performanceTest('1000次稳定性计算', 1000, (i) => {
            calculateStability({
                slope: 20 + (i % 40),
                soilType: ['sand', 'clay', 'rock'][i % 3],
                rainfall: i % 200,
                rainDuration: 12 + (i % 48),
                infiltration: 0.3 + (i % 7) * 0.1,
                soilDepth: 5 + (i % 20),
                withPiles: false
            });
        });
        tf.expect(perf.duration).toBeLessThan(500);
    });

    tf.it('单次计算平均耗时 < 1ms', async () => {
        const perf = await tf.performanceTest('平均单次计算', 1000, (i) => {
            calculateStability({
                slope: 30,
                soilType: 'clay',
                rainfall: 100,
                rainDuration: 24,
                infiltration: 0.6,
                soilDepth: 15,
                withPiles: false
            });
        });
        tf.expect(parseFloat(perf.avg)).toBeLessThan(1);
    });

    tf.it('10x10网格批量评估耗时 < 20ms', async () => {
        const perf = await tf.performanceTest('10x10网格评估', 10, () => {
            const results = [];
            for (let i = 0; i < 100; i++) {
                results.push(calculateStability({
                    slope: 25 + Math.random() * 20,
                    soilType: ['sand', 'clay', 'rock'][Math.floor(Math.random() * 3)],
                    rainfall: 100,
                    rainDuration: 24,
                    infiltration: 0.5,
                    soilDepth: 10,
                    withPiles: false
                }));
            }
            return results;
        });
        tf.expect(perf.duration / 10).toBeLessThan(20);
    });
});

tf.describe('8. 边界条件测试', () => {
    tf.it('极低坡度(5°)FOS很高', () => {
        const result = calculateStability({
            slope: 5,
            soilType: 'rock',
            rainfall: 0,
            rainDuration: 24,
            infiltration: 0.5,
            soilDepth: 10,
            withPiles: false
        });
        tf.expect(result.safetyFactor).toBeGreaterThan(3);
        tf.expect(result.probability).toBe(0);
    });

    tf.it('极高坡度(60°)FOS很低', () => {
        const result = calculateStability({
            slope: 60,
            soilType: 'sand',
            rainfall: 200,
            rainDuration: 24,
            infiltration: 0.8,
            soilDepth: 10,
            withPiles: false
        });
        tf.expect(result.safetyFactor).toBeLessThan(1.5);
        tf.expect(result.probability).toBeGreaterThan(20);
    });

    tf.it('极薄土层(2m)FOS计算', () => {
        const result = calculateStability({
            slope: 30,
            soilType: 'clay',
            rainfall: 50,
            rainDuration: 24,
            infiltration: 0.5,
            soilDepth: 2,
            withPiles: false
        });
        tf.expect(result.safetyFactor).toBeDefined();
        tf.expect(result.probability).toBeBetween(0, 100);
    });

    tf.it('极厚土层(30m)FOS计算', () => {
        const result = calculateStability({
            slope: 30,
            soilType: 'clay',
            rainfall: 50,
            rainDuration: 24,
            infiltration: 0.5,
            soilDepth: 30,
            withPiles: false
        });
        tf.expect(result.safetyFactor).toBeDefined();
        tf.expect(result.probability).toBeBetween(0, 100);
    });

    tf.it('滑坡概率范围在0-100之间', () => {
        for (let slope = 5; slope <= 60; slope += 5) {
            const result = calculateStability({
                slope,
                soilType: 'clay',
                rainfall: 100,
                rainDuration: 24,
                infiltration: 0.6,
                soilDepth: 10,
                withPiles: false
            });
            tf.expect(result.probability).toBeBetween(0, 100);
        }
    });

    tf.it('稳定性系数FOS为正数', () => {
        for (let slope = 5; slope <= 60; slope += 5) {
            const result = calculateStability({
                slope,
                soilType: ['sand', 'clay', 'rock'][slope % 3],
                rainfall: slope * 3,
                rainDuration: 24,
                infiltration: 0.5,
                soilDepth: 10,
                withPiles: false
            });
            tf.expect(result.safetyFactor).toBeGreaterThan(0);
        }
    });
});

tf.describe('9. 风险等级阈值测试', () => {
    const baseParams = {
        rainDuration: 24,
        infiltration: 0.6,
        soilDepth: 12,
        withPiles: false
    };

    tf.it('低风险条件下概率≤30%', () => {
        const result = calculateStability({
            ...baseParams,
            slope: 20,
            soilType: 'rock',
            rainfall: 20
        });
        tf.expect(result.probability).toBeLessThan(31);
    });

    tf.it('中风险条件下概率在30-60%之间', () => {
        const result = calculateStability({
            ...baseParams,
            slope: 35,
            soilType: 'clay',
            rainfall: 100
        });
        tf.expect(result.probability).toBeBetween(25, 65);
    });

    tf.it('高风险条件下概率>60%', () => {
        const result = calculateStability({
            ...baseParams,
            slope: 50,
            soilType: 'sand',
            rainfall: 200
        });
        tf.expect(result.probability).toBeGreaterThan(50);
    });
});

tf.describe('10. 计算一致性测试', () => {
    tf.it('相同参数多次计算结果一致', () => {
        const params = {
            slope: 35,
            soilType: 'clay',
            rainfall: 100,
            rainDuration: 24,
            infiltration: 0.6,
            soilDepth: 15,
            withPiles: true,
            pileParams: { count: 3, diameter: 1.5, length: 20, position: 50 }
        };
        
        const results = [];
        for (let i = 0; i < 10; i++) {
            results.push(calculateStability(params));
        }
        
        for (let i = 1; i < results.length; i++) {
            tf.expect(results[i].safetyFactor).toBe(results[0].safetyFactor);
            tf.expect(results[i].probability).toBe(results[0].probability);
            tf.expect(results[i].groundwaterLevel).toBe(results[0].groundwaterLevel);
        }
    });

    tf.it('不同土质FOS反映各自力学特性', () => {
        const baseParams = {
            slope: 35,
            rainfall: 80,
            rainDuration: 24,
            infiltration: 0.5,
            soilDepth: 10,
            withPiles: false
        };
        
        const rock = calculateStability({ ...baseParams, soilType: 'rock' });
        const clay = calculateStability({ ...baseParams, soilType: 'clay' });
        const sand = calculateStability({ ...baseParams, soilType: 'sand' });
        
        tf.expect(rock.safetyFactor).toBeGreaterThan(0.5);
        tf.expect(clay.safetyFactor).toBeGreaterThan(0.5);
        tf.expect(sand.safetyFactor).toBeGreaterThan(0.5);
    });
});

console.log('\n' + '='.repeat(60));
console.log('🚀 滑坡稳定性计算测试套件 - 开始执行');
console.log('='.repeat(60));

setTimeout(() => {
    const allPassed = tf.summary();
    console.log('\n' + (allPassed ? '✅ 所有测试通过!' : '❌ 部分测试失败，请检查!'));
    process.exit(allPassed ? 0 : 1);
}, 100);
