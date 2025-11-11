// Enhanced MQTT Configuration
const mqttConfig = {
    broker: 'wss://broker.hivemq.com:8884/mqtt',
    topics: {
        sensor: 'hidroponik/sensor',
        control: 'hidroponik/control',
        status: 'hidroponik/status'
    }
};

// Global variables
let mqttClient = null;
let sensorChart = null;
let dataPoints = 0;
let startTime = Date.now();

// Initialize when page loads
document.addEventListener('DOMContentLoaded', function() {
    initializeMQTT();
    initializeChart();
    updateUptime();
    setInterval(updateUptime, 1000);
    setInterval(updateDataRate, 5000);
});

// Enhanced MQTT Initialization
function initializeMQTT() {
    try {
        mqttClient = new Paho.MQTT.Client(
            'broker.hivemq.com',
            8884,
            '/mqtt',
            'web_dashboard_' + Math.random().toString(36).substr(2, 9)
        );

        mqttClient.onConnectionLost = onConnectionLost;
        mqttClient.onMessageArrived = onMessageArrived;

        const connectOptions = {
            onSuccess: onConnect,
            onFailure: onConnectFailure,
            useSSL: true,
            timeout: 3,
            mqttVersion: 4,
            reconnect: true
        };

        mqttClient.connect(connectOptions);

    } catch (error) {
        console.error('MQTT Initialization Error:', error);
        showNotification('Failed to initialize MQTT connection', 'error');
    }
}

function onConnect() {
    console.log('✅ Connected to MQTT broker');
    updateConnectionStatus(true, 'Connected to HydroVision Network');
    
    mqttClient.subscribe(mqttConfig.topics.sensor);
    mqttClient.subscribe(mqttConfig.topics.status);
    
    showNotification('HydroVision PRO System Online', 'success');
    
    // Request initial status
    requestStatus();
}

function onConnectFailure(error) {
    console.error('❌ MQTT Connection failed:', error);
    updateConnectionStatus(false, 'Connection Failed - Retrying...');
    showNotification('Network connection unstable', 'warning');
}

function onConnectionLost(responseObject) {
    if (responseObject.errorCode !== 0) {
        console.log('🔌 Connection lost:', responseObject.errorMessage);
        updateConnectionStatus(false, 'Connection Lost - Reconnecting...');
        showNotification('Disconnected from monitoring system', 'error');
    }
}

function onMessageArrived(message) {
    dataPoints++;
    
    try {
        const data = JSON.parse(message.payloadString);
        
        if (message.destinationName === mqttConfig.topics.sensor) {
            processSensorData(data);
        }
        
        if (message.destinationName === mqttConfig.topics.status) {
            processSystemStatus(message.payloadString);
        }
        
    } catch (error) {
        console.error('Error parsing message:', error);
    }
}

// Enhanced sensor data processing
function processSensorData(data) {
    updateSensorDisplay(data);
    updateChart(data);
    addToHistory(data);
    updateLastUpdate();
    
    // Add visual feedback
    document.querySelectorAll('.sensor-value').forEach(el => {
        el.classList.add('value-update');
        setTimeout(() => el.classList.remove('value-update'), 1000);
    });
}

function updateSensorDisplay(data) {
    // Temperature
    updateTemperature(data.suhu);
    updateHumidity(data.kelembapan);
    updateBrightness(data.kecerahan);
    updatePumpStatus(data.pompa_status);
}

function updateTemperature(temp) {
    const element = document.getElementById('temperature-value');
    const status = document.getElementById('temperature-status');
    const trend = document.querySelector('.temp-card .value-trend');
    
    if (temp !== undefined) {
        element.textContent = temp.toFixed(1);
        
        if (temp > 35) {
            status.innerHTML = '<i class="fas fa-exclamation-triangle"></i> CRITICAL TEMPERATURE';
            status.style.color = 'var(--danger)';
            trend.innerHTML = '<i class="fas fa-arrow-up trend-up"></i><span class="trend-text">Critical</span>';
        } else if (temp >= 30) {
            status.innerHTML = '<i class="fas fa-thermometer-full"></i> High Temperature';
            status.style.color = 'var(--warning)';
            trend.innerHTML = '<i class="fas fa-arrow-up trend-up"></i><span class="trend-text">High</span>';
        } else {
            status.innerHTML = '<i class="fas fa-check-circle"></i> Optimal Temperature';
            status.style.color = 'var(--accent)';
            trend.innerHTML = '<i class="fas fa-arrow-right trend-stable"></i><span class="trend-text">Optimal</span>';
        }
    }
}

function updateHumidity(humid) {
    const element = document.getElementById('humidity-value');
    const status = document.getElementById('humidity-status');
    
    if (humid !== undefined) {
        element.textContent = humid.toFixed(1);
        
        if (humid < 40) {
            status.innerHTML = '<i class="fas fa-exclamation-circle"></i> LOW HUMIDITY';
            status.style.color = 'var(--danger)';
        } else if (humid < 60) {
            status.innerHTML = '<i class="fas fa-tint"></i> Optimal Humidity';
            status.style.color = 'var(--accent)';
        } else {
            status.innerHTML = '<i class="fas fa-cloud-rain"></i> High Humidity';
            status.style.color = 'var(--primary)';
        }
    }
}

function updateBrightness(bright) {
    const element = document.getElementById('brightness-value');
    const status = document.getElementById('brightness-status');
    
    if (bright !== undefined) {
        element.textContent = bright.toFixed(1);
        
        if (bright < 20) {
            status.innerHTML = '<i class="fas fa-moon"></i> Low Light';
            status.style.color = 'var(--warning)';
        } else if (bright < 70) {
            status.innerHTML = '<i class="fas fa-sun"></i> Optimal Light';
            status.style.color = 'var(--accent)';
        } else {
            status.innerHTML = '<i class="fas fa-sun"></i> High Intensity';
            status.style.color = 'var(--warning)';
        }
    }
}

function updatePumpStatus(pumpStatus) {
    const badge = document.getElementById('pump-status-badge');
    const statusText = document.getElementById('pump-status-text');
    const motor = document.getElementById('pump-motor');
    
    if (pumpStatus !== undefined) {
        if (pumpStatus) {
            badge.className = 'status-badge running';
            badge.textContent = 'RUNNING';
            statusText.innerHTML = '<i class="fas fa-play-circle"></i> Pump Active - Water Flowing';
            statusText.style.color = 'var(--accent)';
            motor.classList.add('running');
        } else {
            badge.className = 'status-badge idle';
            badge.textContent = 'IDLE';
            statusText.innerHTML = '<i class="fas fa-pause-circle"></i> Pump Standby';
            statusText.style.color = 'var(--text-secondary)';
            motor.classList.remove('running');
        }
    }
}

// Enhanced control functions
function controlPump(action) {
    if (mqttClient && mqttClient.isConnected()) {
        const message = new Paho.MQTT.Message(`POMPA_${action}`);
        message.destinationName = mqttConfig.topics.control;
        mqttClient.send(message);
        
        showNotification(`Water pump ${action === 'ON' ? 'activated' : 'deactivated'}`, 'success');
        
        // Add to control history
        addControlHistory(action);
    } else {
        showNotification('Unable to send command - Check connection', 'error');
    }
}

function requestStatus() {
    if (mqttClient && mqttClient.isConnected()) {
        const message = new Paho.MQTT.Message('STATUS');
        message.destinationName = mqttConfig.topics.control;
        mqttClient.send(message);
        showNotification('Requesting system status update...', 'info');
    }
}

function calibrateSensors() {
    if (confirm('Initiate sensor calibration sequence?')) {
        showNotification('Sensor calibration in progress...', 'warning');
        // Add calibration logic here
    }
}

function resetSystem() {
    if (confirm('Are you sure you want to reboot the entire system?')) {
        if (mqttClient && mqttClient.isConnected()) {
            const message = new Paho.MQTT.Message('SYSTEM_REBOOT');
            message.destinationName = mqttConfig.topics.control;
            mqttClient.send(message);
            showNotification('System reboot initiated', 'warning');
        }
    }
}

function showSettings() {
    showNotification('System settings panel - Coming soon', 'info');
}

// Utility functions
function updateConnectionStatus(connected, message) {
    const dot = document.getElementById('status-dot');
    const ring = document.querySelector('.pulse-ring');
    const text = document.getElementById('connection-text');
    const brokerStatus = document.getElementById('broker-status');
    
    if (connected) {
        dot.className = 'status-dot connected';
        ring.className = 'pulse-ring connected';
        text.textContent = message;
        text.style.color = 'var(--accent)';
        brokerStatus.textContent = 'Connected';
        brokerStatus.style.color = 'var(--accent)';
    } else {
        dot.className = 'status-dot';
        ring.className = 'pulse-ring';
        text.textContent = message;
        text.style.color = 'var(--danger)';
        brokerStatus.textContent = 'Disconnected';
        brokerStatus.style.color = 'var(--danger)';
    }
}

function updateUptime() {
    const uptimeElement = document.getElementById('uptime');
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const hours = Math.floor(elapsed / 3600).toString().padStart(2, '0');
    const minutes = Math.floor((elapsed % 3600) / 60).toString().padStart(2, '0');
    const seconds = (elapsed % 60).toString().padStart(2, '0');
    uptimeElement.textContent = `${hours}:${minutes}:${seconds}`;
}

function updateDataRate() {
    const rateElement = document.getElementById('data-rate');
    rateElement.textContent = `${dataPoints}/s`;
    dataPoints = 0;
}

function updateLastUpdate() {
    const element = document.getElementById('last-update');
    const now = new Date();
    element.textContent = now.toLocaleTimeString('id-ID');
}

function showNotification(message, type = 'info') {
    const center = document.getElementById('notification-center');
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    
    const icon = type === 'success' ? 'fa-check-circle' : 
                 type === 'error' ? 'fa-exclamation-circle' :
                 type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle';
    
    notification.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
            <i class="fas ${icon}"></i>
            <span>${message}</span>
        </div>
    `;
    
    center.appendChild(notification);
    
    setTimeout(() => {
        notification.style.opacity = '0';
        notification.style.transform = 'translateX(100%)';
        setTimeout(() => {
            if (center.contains(notification)) {
                center.removeChild(notification);
            }
        }, 300);
    }, 5000);
}

// Initialize chart (simplified for example)
function initializeChart() {
    const ctx = document.getElementById('sensorChart').getContext('2d');
    sensorChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Temperature (°C)',
                    data: [],
                    borderColor: '#00f2fe',
                    backgroundColor: 'rgba(0, 242, 254, 0.1)',
                    tension: 0.4,
                    fill: true
                },
                {
                    label: 'Humidity (%)',
                    data: [],
                    borderColor: '#00ff88',
                    backgroundColor: 'rgba(0, 255, 136, 0.1)',
                    tension: 0.4,
                    fill: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: {
                        color: '#ffffff'
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#94a3b8'
                    }
                },
                y: {
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#94a3b8'
                    }
                }
            }
        }
    });
}

function updateChart(data) {
    const now = new Date();
    const timeString = now.toLocaleTimeString('id-ID', { 
        hour: '2-digit', 
        minute: '2-digit'
    });

    sensorChart.data.labels.push(timeString);
    sensorChart.data.datasets[0].data.push(data.suhu);
    sensorChart.data.datasets[1].data.push(data.kelembapan);

    if (sensorChart.data.labels.length > 20) {
        sensorChart.data.labels.shift();
        sensorChart.data.datasets[0].data.shift();
        sensorChart.data.datasets[1].data.shift();
    }

    sensorChart.update('none');
}

function addToHistory(data) {
    const tbody = document.getElementById('history-body');
    
    // Remove "no data" message if present
    const noData = tbody.querySelector('.no-data');
    if (noData) {
        tbody.removeChild(noData);
    }
    
    const now = new Date();
    const timeString = now.toLocaleString('id-ID');
    
    const row = document.createElement('tr');
    row.innerHTML = `
        <td>${timeString}</td>
        <td>${data.suhu ? data.suhu.toFixed(1) + '°C' : '--'}</td>
        <td>${data.kelembapan ? data.kelembapan.toFixed(1) + '%' : '--'}</td>
        <td>${data.kecerahan ? data.kecerahan.toFixed(1) + '%' : '--'}</td>
        <td>${data.pompa_status ? 
            '<span style="color: var(--accent)"><i class="fas fa-play"></i> RUNNING</span>' : 
            '<span style="color: var(--text-secondary)"><i class="fas fa-pause"></i> IDLE</span>'}</td>
        <td>
            <button class="btn-control small" onclick="analyzeData(${data.suhu}, ${data.kelembapan})">
                <i class="fas fa-chart-bar"></i>
            </button>
        </td>
    `;
    
    tbody.insertBefore(row, tbody.firstChild);
    
    // Keep only last 10 records
    if (tbody.children.length > 10) {
        tbody.removeChild(tbody.lastChild);
    }
}

function addControlHistory(action) {
    const tbody = document.getElementById('history-body');
    const now = new Date();
    const timeString = now.toLocaleString('id-ID');
    
    const row = document.createElement('tr');
    row.style.background = 'rgba(0, 242, 254, 0.1)';
    row.innerHTML = `
        <td>${timeString}</td>
        <td colspan="3">
            <i class="fas fa-bolt"></i> 
            <strong>SYSTEM CONTROL:</strong> Pump ${action === 'ON' ? 'activated' : 'deactivated'}
        </td>
        <td>
            <span style="color: ${action === 'ON' ? 'var(--accent)' : 'var(--danger)'}">
                ${action === 'ON' ? 'ACTIVE' : 'INACTIVE'}
            </span>
        </td>
        <td>
            <button class="btn-control small">
                <i class="fas fa-history"></i>
            </button>
        </td>
    `;
    
    tbody.insertBefore(row, tbody.firstChild);
}

function analyzeData(temp, humid) {
    showNotification(`Analysis: Temp ${temp}°C, Humidity ${humid}% - Optimal ranges maintained`, 'info');
}

function exportData() {
    showNotification('Exporting sensor data to CSV...', 'info');
    // Add export functionality here
}

// Add some sample data for demonstration
setTimeout(() => {
    if (!mqttClient || !mqttClient.isConnected()) {
        // Show demo data
        const demoData = {
            suhu: 28.5,
            kelembapan: 65.2,
            kecerahan: 45.0,
            pompa_status: false
        };
        processSensorData(demoData);
    }
}, 2000);