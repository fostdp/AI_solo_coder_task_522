class TestFramework {
    constructor() {
        this.testResults = [];
        this.passed = 0;
        this.failed = 0;
        this.startTime = 0;
    }

    describe(suiteName, fn) {
        console.log(`\n📦 Test Suite: ${suiteName}`);
        console.log('='.repeat(60));
        fn();
    }

    it(testName, fn) {
        try {
            this.startTime = Date.now();
            fn();
            const duration = Date.now() - this.startTime;
            console.log(`  ✅ ${testName} (${duration}ms)`);
            this.passed++;
            this.testResults.push({ name: testName, status: 'passed', duration });
        } catch (error) {
            const duration = Date.now() - this.startTime;
            console.log(`  ❌ ${testName} (${duration}ms)`);
            console.log(`     Error: ${error.message}`);
            this.failed++;
            this.testResults.push({ name: testName, status: 'failed', duration, error: error.message });
        }
    }

    expect(actual) {
        return {
            toBe: (expected) => {
                if (actual !== expected) {
                    throw new Error(`Expected ${expected}, got ${actual}`);
                }
            },
            toBeCloseTo: (expected, precision = 2) => {
                if (Math.abs(actual - expected) > Math.pow(10, -precision) / 2) {
                    throw new Error(`Expected ${expected} to be close to ${actual}`);
                }
            },
            toBeGreaterThan: (expected) => {
                if (actual <= expected) {
                    throw new Error(`Expected ${actual} to be greater than ${expected}`);
                }
            },
            toBeLessThan: (expected) => {
                if (actual >= expected) {
                    throw new Error(`Expected ${actual} to be less than ${expected}`);
                }
            },
            toBeBetween: (min, max) => {
                if (actual < min || actual > max) {
                    throw new Error(`Expected ${actual} to be between ${min} and ${max}`);
                }
            },
            toBeTruthy: () => {
                if (!actual) {
                    throw new Error(`Expected truthy value, got ${actual}`);
                }
            },
            toBeDefined: () => {
                if (actual === undefined) {
                    throw new Error(`Expected value to be defined`);
                }
            },
            toEqual: (expected) => {
                if (JSON.stringify(actual) !== JSON.stringify(expected)) {
                    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
                }
            }
        };
    }

    summary() {
        console.log('\n' + '='.repeat(60));
        console.log(`📊 Test Summary: ${this.passed} passed, ${this.failed} failed`);
        console.log(`Total: ${this.passed + this.failed} tests`);
        if (this.failed > 0) {
            console.log('\n❌ Failed Tests:');
            this.testResults.filter(t => t.status === 'failed').forEach(t => {
                console.log(`  - ${t.name}: ${t.error}`);
            });
        }
        return this.failed === 0;
    }

    async performanceTest(name, iterations, fn) {
        const start = Date.now();
        for (let i = 0; i < iterations; i++) {
            await fn(i);
        }
        const duration = Date.now() - start;
        const avg = (duration / iterations).toFixed(3);
        console.log(`  ⏱️  ${name}: ${duration}ms total, ${avg}ms avg (${iterations} iterations)`);
        return { duration, avg, iterations };
    }
}

module.exports = TestFramework;
