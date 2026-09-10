// AegisMine Offline Dashboard Controller (Zero-Dependency)
document.addEventListener('DOMContentLoaded', () => {
  // --- Constants & Thresholds ---
  const THRESHOLDS = {
    heartRate: { minSafe: 60, maxSafe: 100, maxWarning: 120 },
    temperature: { minSafe: 35.0, maxSafe: 37.5, maxWarning: 38.5 },
    gas: { maxSafe: 35, maxWarning: 50 },
    battery: { warning: 20, danger: 5 }
  };

  // SVG Map coordinate mapping bounds
  const MAP_LEVELS = {
    'Level 1 Drift': { y: 120, xMin: 120, xMax: 680 },
    'Level 2 Drift': { y: 220, xMin: 180, xMax: 620 },
    'Level 3 Drift': { y: 320, xMin: 100, xMax: 700 },
    'Main Elevator Shaft': { x: 400, yMin: 60, yMax: 340 }
  };

  // Line colors for the custom HTML5 Canvas chart
  const CHART_COLORS = [
    '#06b6d4', // Cyan
    '#a855f7', // Purple
    '#ec4899', // Pink
    '#10b981', // Green
    '#eab308', // Yellow
    '#f97316', // Orange
    '#3b82f6'  // Blue
  ];

  // --- State Variables ---
  let workers = [
    {
      id: "MW-101",
      name: "Marcus Vance",
      role: "Drill Operator",
      heartRate: 74,
      temperature: 36.8,
      humidity: 64,
      gas: 12,
      battery: 88,
      status: "safe",
      level: "Level 1 Drift",
      x: 200,
      y: 120,
      dir: 1,
      vitalsHistory: [70, 72, 75, 71, 74, 76, 73, 75, 74, 74],
      gasHistory: [10, 11, 12, 13, 11, 10, 12, 13, 12, 12],
      isHazardSpiked: false,
      overrides: { heartRate: null, gas: null, temperature: null, battery: null }
    }
  ];

  let currentView = "supervisor"; // "supervisor" or "wearer"
  let selectedWearerId = "MW-101";
  let activeChartTab = "vitals"; // "vitals" or "environment"
  let audioContext = null;
  let audioMuted = true;
  let simulatedAlertsLog = [];
  let telemetryInterval = null;

  // --- Web Audio Alarm Synthesizer ---
  function playAlarm(severity) {
    if (audioMuted) return;
    try {
      if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioContext.state === 'suspended') {
        audioContext.resume();
      }

      const osc = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      osc.connect(gainNode);
      gainNode.connect(audioContext.destination);

      if (severity === 'danger') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(950, audioContext.currentTime);
        gainNode.gain.setValueAtTime(0.12, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
        osc.start();
        osc.stop(audioContext.currentTime + 0.35);
      } else if (severity === 'warning') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(580, audioContext.currentTime);
        gainNode.gain.setValueAtTime(0.08, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.4);
        osc.start();
        osc.stop(audioContext.currentTime + 0.45);
      }
    } catch (e) {
      console.warn("Audio Context block", e);
    }
  }

  // --- Calculate Worker State Status ---
  function evaluateStatus(worker) {
    let severity = "safe";

    // Gas evaluation
    if (worker.gas >= THRESHOLDS.gas.maxWarning) {
      severity = "danger";
    } else if (worker.gas >= THRESHOLDS.gas.maxSafe && severity !== "danger") {
      severity = "warning";
    }

    // Heart Rate evaluation
    if (worker.heartRate >= THRESHOLDS.heartRate.maxWarning || worker.heartRate <= THRESHOLDS.heartRate.minSafe - 10) {
      severity = "danger";
    } else if ((worker.heartRate >= THRESHOLDS.heartRate.maxSafe || worker.heartRate <= THRESHOLDS.heartRate.minSafe) && severity !== "danger") {
      severity = "warning";
    }

    // Temperature evaluation
    if (worker.temperature >= THRESHOLDS.temperature.maxWarning || worker.temperature <= THRESHOLDS.temperature.minSafe - 1) {
      severity = "danger";
    } else if ((worker.temperature >= THRESHOLDS.temperature.maxSafe || worker.temperature <= THRESHOLDS.temperature.minSafe) && severity !== "danger") {
      severity = "warning";
    }

    // Battery evaluation
    if (worker.battery < THRESHOLDS.battery.danger) {
      severity = "danger";
    } else if (worker.battery < THRESHOLDS.battery.warning && severity !== "danger") {
      severity = "warning";
    }

    return severity;
  }

  // --- Telemetry Generator Simulator ---
  function updateTelemetry() {
    workers.forEach(w => {
      // 1. Position tracking movement
      if (w.level === 'Main Elevator Shaft') {
        const bounds = MAP_LEVELS[w.level];
        w.y += w.dir * 6;
        if (w.y >= bounds.yMax) { w.y = bounds.yMax; w.dir = -1; }
        else if (w.y <= bounds.yMin) { w.y = bounds.yMin; w.dir = 1; }
      } else {
        const bounds = MAP_LEVELS[w.level];
        w.x += w.dir * 8;
        if (w.x >= bounds.xMax) { w.x = bounds.xMax; w.dir = -1; }
        else if (w.x <= bounds.xMin) { w.x = bounds.xMin; w.dir = 1; }
        w.y = bounds.y;
      }

      // 2. Battery drainage
      if (w.overrides.battery !== null) {
        w.battery = w.overrides.battery;
      } else {
        w.battery = Math.max(1, +(w.battery - 0.05).toFixed(2));
      }

      // 3. Sensor walks
      let heartRateDelta = Math.floor(Math.random() * 5) - 2;
      let tempDelta = +(Math.random() * 0.2 - 0.1).toFixed(1);
      let gasDelta = Math.floor(Math.random() * 3) - 1;
      let humidityDelta = Math.floor(Math.random() * 3) - 1;

      // Check overrides first
      if (w.overrides.heartRate !== null) {
        w.heartRate = w.overrides.heartRate;
      } else if (w.isHazardSpiked) {
        w.heartRate = Math.min(145, w.heartRate + Math.floor(Math.random() * 6) + 2);
      } else {
        w.heartRate = Math.max(58, Math.min(104, w.heartRate + heartRateDelta));
      }

      if (w.overrides.temperature !== null) {
        w.temperature = w.overrides.temperature;
      } else if (w.isHazardSpiked) {
        w.temperature = +(Math.min(39.5, w.temperature + 0.2)).toFixed(1);
      } else {
        w.temperature = +(Math.max(36.0, Math.min(37.6, w.temperature + tempDelta))).toFixed(1);
      }

      if (w.overrides.gas !== null) {
        w.gas = w.overrides.gas;
      } else if (w.isHazardSpiked) {
        w.gas = Math.min(75, w.gas + Math.floor(Math.random() * 8) + 4);
      } else {
        w.gas = Math.max(4, Math.min(29, w.gas + gasDelta));
      }

      w.humidity = Math.max(45, Math.min(85, w.humidity + humidityDelta));

      // Check for alert events on status changes
      const oldStatus = w.status;
      const newStatus = evaluateStatus(w);
      w.status = newStatus;

      if (oldStatus !== newStatus) {
        let msg = "";
        let detail = "";
        
        if (newStatus === "danger") {
          msg = `CRITICAL ALERT: ${w.name} (${w.id}) entered Danger Zone!`;
          detail = `Vitals Spike: HR ${w.heartRate} BPM, Gas ${w.gas} ppm, Temp ${w.temperature}°C`;
          playAlarm("danger");
        } else if (newStatus === "warning") {
          msg = `Warning: ${w.name} (${w.id}) status elevated.`;
          detail = `HR: ${w.heartRate} BPM, Gas: ${w.gas} ppm. Status monitoring active.`;
          playAlarm("warning");
        } else if (newStatus === "safe" && oldStatus !== "safe") {
          msg = `Clear: ${w.name} (${w.id}) returned to Normal.`;
          detail = `Sensors stable. Vitals tracking normal.`;
        }

        if (msg) {
          logAlert(newStatus, msg, detail);
        }
      }

      // Track rolling history
      w.vitalsHistory.push(w.heartRate);
      w.vitalsHistory.shift();
      w.gasHistory.push(w.gas);
      w.gasHistory.shift();
    });

    renderDashboard();
    drawOfflineChart();

    // If currently displaying wearer HUD, update the visual gauges
    if (currentView === "wearer") {
      updateWearerHUDView();
    }
  }

  // --- Dynamic Dashboard Renderer ---
  function renderDashboard() {
    const totalCount = workers.length;
    const safeCount = workers.filter(w => w.status === 'safe').length;
    const warnCount = workers.filter(w => w.status === 'warning').length;
    const dangCount = workers.filter(w => w.status === 'danger').length;

    document.getElementById('stat-total-workers').innerText = totalCount;
    document.getElementById('stat-safe-workers').innerText = safeCount;
    document.getElementById('stat-warning-workers').innerText = warnCount;
    document.getElementById('stat-danger-workers').innerText = dangCount;

    const dangerCard = document.getElementById('danger-summary-card');
    const globalBadge = document.getElementById('global-status-badge');
    const globalBadgeText = document.getElementById('global-status-text');

    if (dangCount > 0) {
      dangerCard.classList.add('active-alert');
      globalBadge.className = 'status-badge-global has-danger';
      globalBadgeText.innerText = 'DANGER: EVAC LEVEL';
    } else if (warnCount > 0) {
      dangerCard.classList.remove('active-alert');
      globalBadge.className = 'status-badge-global has-warning';
      globalBadgeText.innerText = 'ELEVATED WARNINGS';
    } else {
      dangerCard.classList.remove('active-alert');
      globalBadge.className = 'status-badge-global';
      globalBadgeText.innerText = 'SYSTEM NORMAL';
    }

    const sumGas = workers.reduce((acc, w) => acc + w.gas, 0);
    const avgGas = totalCount > 0 ? Math.round(sumGas / totalCount) : 0;
    document.getElementById('avg-gas-level').innerText = `${avgGas} ppm`;

    let maxGas = -1;
    let highestSector = "N/A";
    workers.forEach(w => {
      if (w.gas > maxGas) {
        maxGas = w.gas;
        highestSector = `${w.level} (${maxGas} ppm)`;
      }
    });
    document.getElementById('highest-gas-sector').innerText = highestSector;

    const mapGroup = document.getElementById('map-workers-group');
    mapGroup.innerHTML = '';
    
    workers.forEach(w => {
      const markerGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
      markerGroup.setAttribute("class", `map-marker ${w.status}`);
      markerGroup.setAttribute("transform", `translate(${w.x}, ${w.y})`);
      markerGroup.addEventListener('click', () => highlightWorkerCard(w.id));

      const pulseCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      pulseCircle.setAttribute("r", "16");
      pulseCircle.setAttribute("class", "marker-pulse");
      
      const innerCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      innerCircle.setAttribute("r", "8.5");
      innerCircle.setAttribute("class", "marker-inner");

      const labelText = document.createElementNS("http://www.w3.org/2000/svg", "text");
      labelText.setAttribute("class", "marker-text");
      labelText.setAttribute("y", "0.5");
      labelText.textContent = w.id.replace("MW-", "");

      const svgTooltip = document.createElementNS("http://www.w3.org/2000/svg", "title");
      svgTooltip.textContent = `${w.name} [${w.id}] | Status: ${w.status.toUpperCase()}\nHR: ${w.heartRate} BPM | Gas: ${w.gas} ppm`;
      markerGroup.appendChild(svgTooltip);

      markerGroup.appendChild(pulseCircle);
      markerGroup.appendChild(innerCircle);
      markerGroup.appendChild(labelText);
      mapGroup.appendChild(markerGroup);
    });

    const gridContainer = document.getElementById('workers-cards-grid');
    const existingCards = Array.from(gridContainer.children);
    
    workers.forEach(w => {
      let card = document.getElementById(`card-${w.id}`);
      
      const hrStatus = w.heartRate >= THRESHOLDS.heartRate.maxWarning ? 'danger' : (w.heartRate >= THRESHOLDS.heartRate.maxSafe ? 'warning' : 'safe');
      const gasStatus = w.gas >= THRESHOLDS.gas.maxWarning ? 'danger' : (w.gas >= THRESHOLDS.gas.maxSafe ? 'warning' : 'safe');
      const tempStatus = w.temperature >= THRESHOLDS.temperature.maxWarning ? 'danger' : (w.temperature >= THRESHOLDS.temperature.maxSafe ? 'warning' : 'safe');
      const battStatus = w.battery < THRESHOLDS.battery.danger ? 'danger' : (w.battery < THRESHOLDS.battery.warning ? 'warning' : 'safe');

      const isManualSpike = w.overrides.heartRate !== null || w.overrides.gas !== null || w.overrides.temperature !== null || w.overrides.battery !== null;

      // Card structure rendering with static, inline HTML SVGs
      const cardHtml = `
        <div class="card-header-v2">
          <div class="worker-identity">
            <div class="worker-avatar-wrapper">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
            </div>
            <div class="worker-info">
              <span class="worker-name">${w.name}</span>
              <div class="worker-id-role">
                <span>${w.id}</span>
                <span>•</span>
                <span>${w.role}</span>
              </div>
            </div>
          </div>
          <span class="worker-status-badge ${w.status}">
            ${w.status === 'danger' ? 
              `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>` : 
              (w.status === 'warning' ? 
                `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>` : 
                `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`
              )
            }
            <span>${w.status}</span>
          </span>
        </div>

        <div class="card-metrics-grid">
          <div class="metric-item ${hrStatus}">
            <div class="metric-header">
              <span>Heart Rate</span>
              <svg class="${w.heartRate > 100 ? 'heartbeat-animation' : ''}" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
            </div>
            <div class="metric-body">
              <span class="metric-value">${w.heartRate}</span>
              <span class="metric-unit">BPM</span>
            </div>
          </div>
          
          <div class="metric-item ${gasStatus}">
            <div class="metric-header">
              <span>Toxic Gas</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"></path></svg>
            </div>
            <div class="metric-body">
              <span class="metric-value">${w.gas}</span>
              <span class="metric-unit">ppm</span>
            </div>
          </div>

          <div class="metric-item ${tempStatus}">
            <div class="metric-header">
              <span>Body Temp</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z"></path></svg>
            </div>
            <div class="metric-body">
              <span class="metric-value">${w.temperature}</span>
              <span class="metric-unit">°C</span>
            </div>
          </div>

          <div class="metric-item">
            <div class="metric-header">
              <span>Humidity</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path></svg>
            </div>
            <div class="metric-body">
              <span class="metric-value">${w.humidity}</span>
              <span class="metric-unit">%</span>
            </div>
          </div>
        </div>

        <div class="card-footer">
          <span class="card-gps">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
            <span>${w.level}</span>
          </span>
          <span class="card-battery ${battStatus === 'danger' ? 'low' : ''}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="6" width="18" height="12" rx="2" ry="2"></rect><line x1="23" y1="11" x2="23" y2="13"></line></svg>
            <span>${Math.round(w.battery)}%</span>
          </span>
        </div>
        
        ${(w.isHazardSpiked || isManualSpike) ? `
          <button class="btn btn-danger ack-btn" style="margin-top: 6px; padding: 4px 0; justify-content: center; font-size: 0.75rem; border-radius: var(--border-radius-sm);" onclick="resetWorkerHazard('${w.id}')">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px; vertical-align: middle;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
            <span>Acknowledge & Reset Sensor</span>
          </button>
        ` : ''}
      `;

      if (!card) {
        card = document.createElement('div');
        card.id = `card-${w.id}`;
        card.className = `worker-card ${w.status}`;
        gridContainer.appendChild(card);
      }
      
      card.className = `worker-card ${w.status}`;
      card.innerHTML = cardHtml;
    });

    existingCards.forEach(c => {
      const id = c.id.replace('card-', '');
      if (!workers.find(w => w.id === id)) {
        c.remove();
      }
    });
  }

  // --- Dynamic highlight scrolling ---
  function highlightWorkerCard(workerId) {
    const cardEl = document.getElementById(`card-${workerId}`);
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      cardEl.style.outline = '2px solid var(--color-cyan)';
      cardEl.style.boxShadow = '0 0 15px rgba(6, 182, 212, 0.4)';
      setTimeout(() => {
        cardEl.style.outline = 'none';
        cardEl.style.boxShadow = '';
      }, 2000);
    }
  }

  // --- Alert System Event Logger ---
  function logAlert(level, msg, detail) {
    const timestamp = new Date().toLocaleTimeString();
    const alertId = Date.now() + Math.random().toString(36).substr(2, 4);
    
    simulatedAlertsLog.unshift({
      id: alertId,
      time: timestamp,
      level: level,
      msg: msg,
      detail: detail
    });

    if (simulatedAlertsLog.length > 50) {
      simulatedAlertsLog.pop();
    }

    renderAlertsLog();
  }

  function renderAlertsLog() {
    const container = document.getElementById('alerts-log-container');
    const filter = document.querySelector('[id^="filter-log-"].active').id;
    
    let filtered = simulatedAlertsLog;
    if (filter === 'filter-log-warn') {
      filtered = simulatedAlertsLog.filter(l => l.level === 'warning');
    } else if (filter === 'filter-log-danger') {
      filtered = simulatedAlertsLog.filter(l => l.level === 'danger');
    }

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-alerts">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--color-safe)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span>No matching alarms recorded.</span>
        </div>
      `;
      return;
    }

    container.innerHTML = '';
    filtered.forEach(log => {
      const item = document.createElement('div');
      item.className = `alert-item ${log.level}`;
      item.innerHTML = `
        <div class="alert-time">${log.time}</div>
        <div class="alert-text-wrapper">
          <div class="alert-msg">${log.msg}</div>
          <div class="alert-detail">${log.detail}</div>
        </div>
      `;
      container.appendChild(item);
    });
  }

  // --- Custom HTML5 Canvas Chart Renderer ---
  function drawOfflineChart() {
    const canvas = document.getElementById('realtimeTelemetryChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    
    // Scale layout for sharp renders
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    
    const width = rect.width;
    const height = rect.height;
    
    // Canvas background fill
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);
    
    const paddingLeft = 45;
    const paddingRight = 20;
    const paddingTop = 25;
    const paddingBottom = 45;
    
    const graphWidth = width - paddingLeft - paddingRight;
    const graphHeight = height - paddingTop - paddingBottom;
    
    const minVal = activeChartTab === "vitals" ? 40 : 0;
    const maxVal = activeChartTab === "vitals" ? 150 : 80;
    const range = maxVal - minVal;
    
    // Draw grid lines
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '10px Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    
    const gridLines = 4;
    for (let i = 0; i <= gridLines; i++) {
      const yVal = minVal + (range * i) / gridLines;
      const yPos = paddingTop + graphHeight - (graphHeight * i) / gridLines;
      
      ctx.beginPath();
      ctx.moveTo(paddingLeft, yPos);
      ctx.lineTo(width - paddingRight, yPos);
      ctx.stroke();
      
      ctx.fillText(Math.round(yVal), paddingLeft - 8, yPos);
    }
    
    // Plot lines
    workers.forEach((w, idx) => {
      const history = activeChartTab === "vitals" ? w.vitalsHistory : w.gasHistory;
      if (history.length < 2) return;
      
      const color = CHART_COLORS[idx % CHART_COLORS.length];
      
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      
      history.forEach((val, step) => {
        const x = paddingLeft + (graphWidth * step) / (history.length - 1);
        const y = paddingTop + graphHeight - (graphHeight * (val - minVal)) / range;
        
        if (step === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();
      
      // Draw points
      ctx.fillStyle = color;
      history.forEach((val, step) => {
        const x = paddingLeft + (graphWidth * step) / (history.length - 1);
        const y = paddingTop + graphHeight - (graphHeight * (val - minVal)) / range;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      });
    });
    
    // Draw Legend
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    let legendX = paddingLeft;
    
    workers.forEach((w, idx) => {
      const color = CHART_COLORS[idx % CHART_COLORS.length];
      ctx.fillStyle = color;
      ctx.fillRect(legendX, height - 20, 10, 10);
      
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(w.name, legendX + 14, height - 21);
      
      legendX += ctx.measureText(w.name).width + 35;
    });
  }

  // --- Wearer Jacket HUD Rendering ---
  function updateWearerHUDDropdown() {
    const select = document.getElementById('wearer-miner-select');
    const currentValue = select.value || selectedWearerId;
    
    select.innerHTML = '';
    workers.forEach(w => {
      const opt = document.createElement('option');
      opt.value = w.id;
      opt.text = `${w.name} (${w.id})`;
      select.appendChild(opt);
    });

    select.value = currentValue;
    if (!select.value && workers.length > 0) {
      select.value = workers[0].id;
    }
    selectedWearerId = select.value;
  }

  function loadSelectedWearerToHUD() {
    const w = workers.find(miner => miner.id === selectedWearerId);
    if (!w) return;

    document.getElementById('hud-detail-name').innerText = w.name;
    document.getElementById('hud-detail-id').innerText = w.id;
    document.getElementById('hud-detail-role').innerText = w.role;
    document.getElementById('hud-detail-gps').innerText = w.level;

    document.getElementById('slider-hr').value = w.heartRate;
    document.getElementById('slider-hr-val').innerText = `${w.heartRate} BPM`;

    document.getElementById('slider-gas').value = w.gas;
    document.getElementById('slider-gas-val').innerText = `${w.gas} ppm`;

    document.getElementById('slider-temp').value = w.temperature;
    document.getElementById('slider-temp-val').innerText = `${w.temperature} °C`;

    document.getElementById('slider-batt').value = Math.round(w.battery);
    document.getElementById('slider-batt-val').innerText = `${Math.round(w.battery)}%`;

    updateWearerHUDView();
  }

  function updateWearerHUDView() {
    const w = workers.find(miner => miner.id === selectedWearerId);
    if (!w) return;

    document.getElementById('hud-val-hr').innerText = w.heartRate;
    document.getElementById('hud-val-gas').innerText = w.gas;
    document.getElementById('hud-val-temp').innerText = w.temperature;

    const circumference = 314.16;

    const hrPct = Math.max(0, Math.min(100, ((w.heartRate - 40) / 110) * 100));
    const hrOffset = circumference - (circumference * hrPct) / 100;
    const hrRing = document.getElementById('gauge-hr-ring');
    if (hrRing) {
      hrRing.setAttribute('stroke-dashoffset', hrOffset);
      const hrStatus = w.heartRate >= THRESHOLDS.heartRate.maxWarning ? 'danger' : (w.heartRate >= THRESHOLDS.heartRate.maxSafe ? 'warning' : 'safe');
      hrRing.setAttribute('stroke', `var(--color-${hrStatus})`);
    }

    const gasPct = Math.max(0, Math.min(100, (w.gas / 80) * 100));
    const gasOffset = circumference - (circumference * gasPct) / 100;
    const gasRing = document.getElementById('gauge-gas-ring');
    if (gasRing) {
      gasRing.setAttribute('stroke-dashoffset', gasOffset);
      const gasStatus = w.gas >= THRESHOLDS.gas.maxWarning ? 'danger' : (w.gas >= THRESHOLDS.gas.maxSafe ? 'warning' : 'safe');
      gasRing.setAttribute('stroke', `var(--color-${gasStatus})`);
    }

    const tempPct = Math.max(0, Math.min(100, ((w.temperature - 34) / 6) * 100));
    const tempOffset = circumference - (circumference * tempPct) / 100;
    const tempRing = document.getElementById('gauge-temp-ring');
    if (tempRing) {
      tempRing.setAttribute('stroke-dashoffset', tempOffset);
      const tempStatus = w.temperature >= THRESHOLDS.temperature.maxWarning ? 'danger' : (w.temperature >= THRESHOLDS.temperature.maxSafe ? 'warning' : 'safe');
      tempRing.setAttribute('stroke', `var(--color-${tempStatus})`);
    }

    const banner = document.getElementById('hud-status-banner');
    const bannerText = document.getElementById('hud-status-text');
    const bannerIconWrapper = document.getElementById('hud-status-icon-wrapper');
    const bannerDesc = banner.querySelector('span:last-child');

    banner.className = `summary-card ${w.status}`;
    if (w.status === 'danger') {
      bannerText.innerText = 'JACKET STATUS: CRITICAL HAZARD';
      bannerDesc.innerText = 'Evacuation commands active. Proceed immediately to the nearest Refuge Station.';
      bannerIconWrapper.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
    } else if (w.status === 'warning') {
      bannerText.innerText = 'JACKET STATUS: ELEVATED WARNING';
      bannerDesc.innerText = 'Vitals or environmental limits elevated. Stand by for command override checks.';
      bannerIconWrapper.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`;
    } else {
      bannerText.innerText = 'JACKET STATUS: SECURE';
      bannerDesc.innerText = 'All physiological telemetry and environmental sensor arrays normal.';
      bannerIconWrapper.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`;
    }
  }

  // --- Segmented Views Toggling ---
  const btnSupervisor = document.getElementById('nav-btn-supervisor');
  const btnWearer = document.getElementById('nav-btn-wearer');
  const viewSupervisor = document.getElementById('supervisor-view');
  const viewWearer = document.getElementById('wearer-view');

  btnSupervisor.addEventListener('click', () => {
    btnSupervisor.classList.add('active');
    btnWearer.classList.remove('active');
    viewSupervisor.style.display = 'grid';
    viewWearer.style.display = 'none';
    currentView = "supervisor";
    renderDashboard();
    drawOfflineChart();
  });

  btnWearer.addEventListener('click', () => {
    btnWearer.classList.add('active');
    btnSupervisor.classList.remove('active');
    viewSupervisor.style.display = 'none';
    viewWearer.style.display = 'grid';
    currentView = "wearer";
    
    updateWearerHUDDropdown();
    loadSelectedWearerToHUD();
  });

  // Miner Selector in HUD
  document.getElementById('wearer-miner-select').addEventListener('change', (e) => {
    selectedWearerId = e.target.value;
    loadSelectedWearerToHUD();
  });

  // --- Sliders Listeners for Overrides ---
  function applyOverride(metric, val) {
    const w = workers.find(miner => miner.id === selectedWearerId);
    if (!w) return;
    
    w.overrides[metric] = val;
    
    if (metric === 'heartRate') w.heartRate = val;
    if (metric === 'gas') w.gas = val;
    if (metric === 'temperature') w.temperature = val;
    if (metric === 'battery') w.battery = val;

    w.status = evaluateStatus(w);
    updateWearerHUDView();
  }

  document.getElementById('slider-hr').addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    document.getElementById('slider-hr-val').innerText = `${val} BPM`;
    applyOverride('heartRate', val);
  });

  document.getElementById('slider-gas').addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    document.getElementById('slider-gas-val').innerText = `${val} ppm`;
    applyOverride('gas', val);
  });

  document.getElementById('slider-temp').addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    document.getElementById('slider-temp-val').innerText = `${val} °C`;
    applyOverride('temperature', val);
  });

  document.getElementById('slider-batt').addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    document.getElementById('slider-batt-val').innerText = `${val}%`;
    applyOverride('battery', val);
  });

  // Restore Autopilot
  document.getElementById('reset-sliders-btn').addEventListener('click', () => {
    const w = workers.find(miner => miner.id === selectedWearerId);
    if (w) {
      w.overrides = { heartRate: null, gas: null, temperature: null, battery: null };
      w.isHazardSpiked = false;
      w.status = "safe";
      document.getElementById('trigger-hazard-btn').classList.remove('active');
      document.getElementById('trigger-hazard-btn').querySelector('span').innerText = "Trigger Hazard";
      
      loadSelectedWearerToHUD();
    }
  });

  // Wearer SOS button
  document.querySelectorAll('[id="hud-sos-btn"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const w = workers.find(miner => miner.id === selectedWearerId);
      if (w) {
        w.isHazardSpiked = true;
        w.overrides.heartRate = 135;
        w.overrides.gas = 68;
        w.overrides.temperature = 39.1;
        w.overrides.battery = 45;

        w.heartRate = 135;
        w.gas = 68;
        w.temperature = 39.1;
        w.status = "danger";

        logAlert('danger', `CRITICAL SOS TRIGGERED: Miner ${w.name} (${w.id}) declared emergency!`, `Jacket manual SOS hardware switch triggered.`);
        playAlarm("danger");

        loadSelectedWearerToHUD();
      }
    });
  });

  // --- Events and Modal Controls ---

  // Chart toggle buttons
  document.getElementById('chart-tab-vitals').addEventListener('click', (e) => {
    document.getElementById('chart-tab-vitals').classList.add('active');
    document.getElementById('chart-tab-environment').classList.remove('active');
    activeChartTab = "vitals";
    drawOfflineChart();
  });

  document.getElementById('chart-tab-environment').addEventListener('click', (e) => {
    document.getElementById('chart-tab-environment').classList.add('active');
    document.getElementById('chart-tab-vitals').classList.remove('active');
    activeChartTab = "environment";
    drawOfflineChart();
  });

  // Log level filtering tabs
  ['all', 'warn', 'danger'].forEach(lvl => {
    document.getElementById(`filter-log-${lvl}`).addEventListener('click', (e) => {
      document.querySelectorAll('[id^="filter-log-"]').forEach(el => el.classList.remove('active'));
      e.currentTarget.classList.add('active');
      renderAlertsLog();
    });
  });

  // Clear alarms
  document.getElementById('clear-alerts-btn').addEventListener('click', () => {
    simulatedAlertsLog = [];
    renderAlertsLog();
  });

  // Audio silencer toggle
  const audioBtn = document.getElementById('toggle-audio-btn');
  audioBtn.addEventListener('click', () => {
    audioMuted = !audioMuted;
    if (audioMuted) {
      audioBtn.querySelector('span').innerText = "Audio: Off";
      audioBtn.querySelector('span').parentElement.querySelector('svg').innerHTML = `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M23 9l-6 6M17 9l6 6"></path>`;
      audioBtn.classList.remove('btn-danger');
    } else {
      audioBtn.querySelector('span').innerText = "Audio: On";
      audioBtn.querySelector('span').parentElement.querySelector('svg').innerHTML = `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>`;
      if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
      }
      playAlarm('warning');
    }
  });

  // Trigger simulated vital/environmental threat hazard
  const hazardBtn = document.getElementById('trigger-hazard-btn');
  hazardBtn.addEventListener('click', () => {
    const targetMiners = workers.filter(w => !w.isHazardSpiked);
    
    if (targetMiners.length === 0) {
      alert("All active mining jackets are currently reporting elevated safety alarms!");
      return;
    }

    const victim = targetMiners[Math.floor(Math.random() * targetMiners.length)];
    victim.isHazardSpiked = true;
    
    logAlert('danger', `ALERT SHIELD SPIKED: Simulated gas leakage in ${victim.level}!`, `Manual hazard trigger dispatched to jacket ${victim.id}.`);
    
    hazardBtn.classList.add('active');
    hazardBtn.querySelector('span').innerText = "Hazard Dispatched";

    renderDashboard();
    if (currentView === "wearer") {
      loadSelectedWearerToHUD();
    }
  });

  // Global window functions for resetting individual jacket sensors (used by HTML button inline)
  window.resetWorkerHazard = function(workerId) {
    const victim = workers.find(w => w.id === workerId);
    if (victim) {
      victim.isHazardSpiked = false;
      victim.overrides = { heartRate: null, gas: null, temperature: null, battery: null };
      victim.gas = 15;
      victim.heartRate = 75;
      victim.temperature = 36.6;
      victim.status = "safe";
      
      logAlert('safe', `RESET: Telemetry sensor reset acknowledged for ${victim.name}.`, `Jacket ${victim.id} telemetry calibration restored.`);
      
      if (!workers.some(w => w.isHazardSpiked)) {
        hazardBtn.classList.remove('active');
        hazardBtn.querySelector('span').innerText = "Trigger Hazard";
      }

      renderDashboard();
      drawOfflineChart();
      if (currentView === "wearer" && selectedWearerId === workerId) {
        loadSelectedWearerToHUD();
      }
    }
  };

  // Add Worker Modal management
  const addModal = document.getElementById('add-worker-modal');
  const addTrigger = document.getElementById('add-worker-trigger');
  const closeBtn = document.getElementById('modal-close-btn');
  const cancelBtn = document.getElementById('modal-cancel-btn');
  const form = document.getElementById('add-worker-form');

  addTrigger.addEventListener('click', () => addModal.classList.add('active'));
  
  const closeModalFunc = () => {
    addModal.classList.remove('active');
    form.reset();
  };

  closeBtn.addEventListener('click', closeModalFunc);
  cancelBtn.addEventListener('click', closeModalFunc);

  // Form submission: Create new jacket state
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('miner-name').value.trim();
    const id = document.getElementById('miner-id').value.trim().toUpperCase();
    const role = document.getElementById('miner-role').value;
    const level = document.getElementById('miner-sector').value;

    if (workers.some(w => w.id === id)) {
      alert(`Jacket with Sensor ID "${id}" is already active and registering coordinates!`);
      return;
    }

    let xVal = 400;
    let yVal = 200;
    if (level !== 'Main Elevator Shaft') {
      const bounds = MAP_LEVELS[level];
      xVal = Math.floor(Math.random() * (bounds.xMax - bounds.xMin)) + bounds.xMin;
      yVal = bounds.y;
    } else {
      const bounds = MAP_LEVELS[level];
      xVal = bounds.x;
      yVal = Math.floor(Math.random() * (bounds.yMax - bounds.yMin)) + bounds.yMin;
    }

    const newWorker = {
      id: id,
      name: name,
      role: role,
      heartRate: 75,
      temperature: 36.8,
      humidity: 60,
      gas: 15,
      battery: 100,
      status: "safe",
      level: level,
      x: xVal,
      y: yVal,
      dir: Math.random() > 0.5 ? 1 : -1,
      vitalsHistory: Array(10).fill(75),
      gasHistory: Array(10).fill(15),
      isHazardSpiked: false,
      overrides: { heartRate: null, gas: null, temperature: null, battery: null }
    };

    workers.push(newWorker);
    logAlert('safe', `Jacket Deployed: ${name} (${id}) connected to telemetry grid.`, `Assigned Role: ${role} | Station: ${level}.`);
    
    closeModalFunc();
    updateWearerHUDDropdown();
    renderDashboard();
    drawOfflineChart();
  });

  // --- Web Serial Hardware Gateway (USB Connector) ---
  let serialPort = null;
  let serialReader = null;
  let serialStreamClosed = null;

  async function connectSerialHardware() {
    const usbBtn = document.getElementById('connect-usb-btn');
    const usbBtnText = document.getElementById('usb-btn-text');

    if (serialPort) {
      try {
        if (serialReader) {
          await serialReader.cancel();
        }
        if (serialPort.readable) {
          await serialStreamClosed;
        }
        await serialPort.close();
        serialPort = null;
        serialReader = null;
        
        // Reset button appearance
        usbBtn.removeAttribute('style');
        usbBtn.style.borderColor = "var(--color-cyan)";
        usbBtn.style.color = "var(--color-cyan)";
        usbBtnText.innerText = "Connect USB";
        
        logAlert('warning', 'USB Gateway: Disconnected from hardware.', 'Serial COM port closed.');
      } catch (err) {
        console.error("Disconnect error", err);
      }
      return;
    }

    if (!("serial" in navigator)) {
      alert("Web Serial API is not supported in this browser. Please use Chrome, Edge, or Opera to connect physical USB hardware!");
      return;
    }

    try {
      // Pick COM port
      serialPort = await navigator.serial.requestPort();
      
      // Open port at 115200 baud
      await serialPort.open({ baudRate: 115200 });

      // Connected style
      usbBtn.style.borderColor = "var(--color-safe)";
      usbBtn.style.color = "#000";
      usbBtn.style.backgroundColor = "var(--color-safe)";
      usbBtnText.innerText = "USB Connected";

      logAlert('safe', 'USB Gateway: Connected to Serial hardware port.', 'Awaiting incoming packet transmissions...');

      const textDecoder = new TextDecoderStream();
      serialStreamClosed = serialPort.readable.pipeTo(textDecoder.writable);
      const readableStream = textDecoder.readable;
      serialReader = readableStream.getReader();

      let serialBuffer = "";

      while (true) {
        const { value, done } = await serialReader.read();
        if (done) {
          break;
        }
        
        serialBuffer += value;
        const lines = serialBuffer.split('\n');
        serialBuffer = lines.pop(); // Keep incomplete line
        
        for (const line of lines) {
          const cleanLine = line.trim();
          if (cleanLine) {
            try {
              const payload = JSON.parse(cleanLine);
              handleIncomingSerialPayload(payload);
            } catch (jsonErr) {
              console.warn("Serial parsing warning:", cleanLine);
            }
          }
        }
      }
    } catch (err) {
      console.error("Web Serial connection failed", err);
      logAlert('danger', 'USB Gateway: Connection failed.', err.message || 'Check COM port connection.');
      serialPort = null;
      serialReader = null;
      
      usbBtn.removeAttribute('style');
      usbBtn.style.borderColor = "var(--color-cyan)";
      usbBtn.style.color = "var(--color-cyan)";
      usbBtnText.innerText = "Connect USB";
    }
  }

  function handleIncomingSerialPayload(payload) {
    const targetId = payload.id || selectedWearerId || "MW-101";
    let target = workers.find(w => w.id === targetId);

    if (!target) {
      const startingLevel = payload.level || "Level 1 Drift";
      let xVal = 400;
      let yVal = 200;
      if (startingLevel !== 'Main Elevator Shaft') {
        const bounds = MAP_LEVELS[startingLevel] || MAP_LEVELS['Level 1 Drift'];
        xVal = Math.floor(Math.random() * (bounds.xMax - bounds.xMin)) + bounds.xMin;
        yVal = bounds.y;
      } else {
        const bounds = MAP_LEVELS[startingLevel];
        xVal = bounds.x;
        yVal = Math.floor(Math.random() * (bounds.yMax - bounds.yMin)) + bounds.yMin;
      }

      target = {
        id: targetId,
        name: payload.name || `IoT Wearer (${targetId})`,
        role: payload.role || "Hardware Jacket",
        heartRate: 75,
        temperature: 36.8,
        humidity: 60,
        gas: 15,
        battery: 100,
        status: "safe",
        level: startingLevel,
        x: xVal,
        y: yVal,
        dir: 1,
        vitalsHistory: Array(10).fill(75),
        gasHistory: Array(10).fill(15),
        isHazardSpiked: false,
        overrides: { heartRate: null, gas: null, temperature: null, battery: null }
      };
      workers.push(target);
      updateWearerHUDDropdown();
    }

    // Set overrides to the incoming serial payload values
    target.overrides.heartRate = payload.heartRate !== undefined ? parseInt(payload.heartRate) : null;
    target.overrides.gas = payload.gas !== undefined ? parseInt(payload.gas) : null;
    target.overrides.temperature = payload.temperature !== undefined ? parseFloat(payload.temperature) : null;
    target.overrides.battery = payload.battery !== undefined ? parseFloat(payload.battery) : null;

    if (payload.humidity !== undefined) target.humidity = parseInt(payload.humidity);
    if (payload.level !== undefined) target.level = payload.level;

    // Apply values
    if (target.overrides.heartRate !== null) target.heartRate = target.overrides.heartRate;
    if (target.overrides.gas !== null) target.gas = target.overrides.gas;
    if (target.overrides.temperature !== null) target.temperature = target.overrides.temperature;
    if (target.overrides.battery !== null) target.battery = target.overrides.battery;

    // Evaluate status
    const oldStatus = target.status;
    const newStatus = evaluateStatus(target);
    target.status = newStatus;

    if (oldStatus !== newStatus) {
      if (newStatus === "danger") {
        logAlert('danger', `CRITICAL HARDWARE SOS: ${target.name} (${target.id}) in Danger!`, `USB Telemetry critical limit breach.`);
        playAlarm("danger");
      } else if (newStatus === "warning") {
        logAlert('warning', `Hardware Warning: ${target.name} (${target.id}) bounds elevated.`, `Check sensor lines.`);
        playAlarm("warning");
      } else {
        logAlert('safe', `Hardware Clear: ${target.name} (${target.id}) status stable.`, `Sensors returned to normal bounds.`);
      }
    }

    target.vitalsHistory.push(target.heartRate);
    target.vitalsHistory.shift();
    target.gasHistory.push(target.gas);
    target.gasHistory.shift();

    renderDashboard();
    drawOfflineChart();

    if (currentView === "wearer" && selectedWearerId === targetId) {
      loadSelectedWearerToHUD();
    }
  }

  // Bind Connect USB button
  document.getElementById('connect-usb-btn').addEventListener('click', connectSerialHardware);

  // --- WiFi HTTP Polling Hardware Gateway ---
  let wifiPollInterval = null;
  let wifiConnectedIP = null;

  async function connectWiFiHardware() {
    const wifiBtn = document.getElementById('connect-wifi-btn');
    const wifiBtnText = document.getElementById('wifi-btn-text');

    // If already connected, disconnect
    if (wifiPollInterval) {
      clearInterval(wifiPollInterval);
      wifiPollInterval = null;
      wifiConnectedIP = null;

      wifiBtn.style.borderColor = '#a855f7';
      wifiBtn.style.color = '#a855f7';
      wifiBtn.style.backgroundColor = '';
      wifiBtnText.innerText = 'Connect WiFi';

      logAlert('warning', 'WiFi Gateway: Disconnected from ESP32.', 'HTTP polling stopped.');
      return;
    }

    // Ask for ESP32 IP address
    const ip = prompt(
      'Enter your ESP32 IP Address:\n\n' +
      '(Find it in the Arduino Serial Monitor after upload)\n\n' +
      'Example: 192.168.1.200',
      '192.168.1.200'
    );

    if (!ip || ip.trim() === '') return;

    const cleanIP = ip.trim();
    const testURL = `http://${cleanIP}/health`;

    // Test connection first
    wifiBtnText.innerText = 'Connecting...';
    wifiBtn.style.color = '#f59e0b';
    wifiBtn.style.borderColor = '#f59e0b';

    try {
      const testResp = await fetch(testURL, { signal: AbortSignal.timeout(4000) });
      if (!testResp.ok) throw new Error(`HTTP ${testResp.status}`);

      // Connection successful
      wifiConnectedIP = cleanIP;
      wifiBtn.style.backgroundColor = '#a855f7';
      wifiBtn.style.borderColor = '#a855f7';
      wifiBtn.style.color = '#fff';
      wifiBtnText.innerText = `WiFi: ${cleanIP}`;

      logAlert('safe', `WiFi Gateway: Connected to ESP32 at ${cleanIP}`, 'Streaming live telemetry from hardware...');

      // Start polling /data every 2 seconds
      wifiPollInterval = setInterval(async () => {
        try {
          const resp = await fetch(`http://${wifiConnectedIP}/data`, {
            signal: AbortSignal.timeout(3000)
          });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const payload = await resp.json();
          handleIncomingSerialPayload(payload);
        } catch (pollErr) {
          console.warn('WiFi poll error:', pollErr.message);
          // If 3 consecutive failures, auto-disconnect
          if (wifiPollInterval) {
            clearInterval(wifiPollInterval);
            wifiPollInterval = null;
            wifiConnectedIP = null;
            wifiBtn.style.backgroundColor = '';
            wifiBtn.style.borderColor = '#a855f7';
            wifiBtn.style.color = '#a855f7';
            wifiBtnText.innerText = 'Connect WiFi';
            logAlert('danger', `WiFi Gateway: Lost connection to ESP32!`, 'Check if the board is powered on and connected to the same WiFi network.');
          }
        }
      }, 2000);

    } catch (err) {
      console.error('WiFi connection test failed:', err);
      wifiBtn.style.backgroundColor = '';
      wifiBtn.style.borderColor = '#a855f7';
      wifiBtn.style.color = '#a855f7';
      wifiBtnText.innerText = 'Connect WiFi';
      logAlert('danger', `WiFi Gateway: Could not reach ESP32 at ${cleanIP}`, `Error: ${err.message}. Ensure ESP32 is on the same WiFi network.`);
    }
  }

  // Bind Connect WiFi button
  document.getElementById('connect-wifi-btn').addEventListener('click', connectWiFiHardware);

  // --- Initialisation ---
  renderDashboard();
  drawOfflineChart();

  // Resize listener to redraw canvas graph on screen size shifts
  window.addEventListener('resize', drawOfflineChart);

  // Start telemetry loop (updates every 2 seconds)
  telemetryInterval = setInterval(updateTelemetry, 2000);
});
