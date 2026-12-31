(function () {
  'use strict';

  var USDT_ADDRESS = '0x0132503108e802c51d0a63c864f1469ae4eb07d5';
  var NETWORK_NAME = 'BEP-20 (BNB Smart Chain)';
  var TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/;

  function selectTab(which) {
    var isDeposit = which === 'deposit';
    var tabDeposit = document.getElementById('tab-deposit');
    var tabAck = document.getElementById('tab-ack');
    var panelDeposit = document.getElementById('panel-deposit');
    var panelAck = document.getElementById('panel-ack');
    if (tabDeposit) tabDeposit.setAttribute('aria-selected', String(isDeposit));
    if (tabAck) tabAck.setAttribute('aria-selected', String(!isDeposit));
    if (panelDeposit) panelDeposit.hidden = !isDeposit;
    if (panelAck) panelAck.hidden = isDeposit;
  }

  async function copyText(text, noteEl, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      if (noteEl) noteEl.textContent = successMsg;
    } catch (_) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        if (noteEl) noteEl.textContent = successMsg;
      } catch (e) {
        if (noteEl) noteEl.textContent = 'Select and copy the text above manually.';
      }
      document.body.removeChild(ta);
    }
  }

  function showError(msg) {
    var el = document.getElementById('onboard-error');
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.hidden = false;
  }

  function start() {
    var qrBox = document.getElementById('onboard-qr-box');
    if (qrBox && typeof window.QRCode === 'function') {
      qrBox.textContent = '';
      new window.QRCode(qrBox, {
        text: USDT_ADDRESS,
        width: 240,
        height: 240,
        colorDark: '#0b0d12',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      });
    }

    var tabDeposit = document.getElementById('tab-deposit');
    var tabAck = document.getElementById('tab-ack');
    var goAck = document.getElementById('onboard-go-ack');
    var backDeposit = document.getElementById('onboard-back-deposit');
    var copyAddr = document.getElementById('onboard-copy-addr');
    var copyNote = document.getElementById('onboard-copy-note');
    var form = document.getElementById('onboard-ack-form');
    var copyReceipt = document.getElementById('onboard-copy-receipt');
    var receiptNote = document.getElementById('onboard-receipt-note');
    var latestReceipt = '';

    if (tabDeposit) tabDeposit.addEventListener('click', function () { selectTab('deposit'); });
    if (tabAck) tabAck.addEventListener('click', function () { selectTab('ack'); });
    if (goAck) goAck.addEventListener('click', function () { selectTab('ack'); });
    if (backDeposit) backDeposit.addEventListener('click', function () { selectTab('deposit'); });

    if (copyAddr) {
      copyAddr.addEventListener('click', function () {
        copyText(USDT_ADDRESS, copyNote, 'BEP-20 USDT address copied.');
      });
    }

    if (copyReceipt) {
      copyReceipt.addEventListener('click', function () {
        if (latestReceipt) copyText(latestReceipt, receiptNote, 'Acknowledgment receipt copied.');
      });
    }

    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        showError('');
        var txInput = document.getElementById('ack-txid');
        var emailInput = document.getElementById('ack-email');
        var confirmBox = document.getElementById('ack-confirm');
        var txid = txInput ? txInput.value.trim() : '';
        var email = emailInput ? emailInput.value.trim() : '';

        if (!TX_HASH_RE.test(txid)) {
          showError('Enter a valid 66-character BEP-20 transaction hash starting with 0x.');
          return;
        }
        if (!confirmBox || !confirmBox.checked) {
          showError('Please confirm the acknowledgment checkbox before submitting.');
          return;
        }

        var submittedAt = new Date().toISOString();
        latestReceipt =
          'Network: ' + NETWORK_NAME + '\n' +
          'Deposit Address: ' + USDT_ADDRESS + '\n' +
          'Transaction ID: ' + txid + '\n' +
          (email ? 'Contact Email: ' + email + '\n' : '') +
          'Acknowledged At: ' + submittedAt;

        var receiptBox = document.getElementById('onboard-receipt');
        var receiptText = document.getElementById('onboard-receipt-text');
        var mailBtn = document.getElementById('onboard-mailto-btn');
        if (receiptText) receiptText.textContent = latestReceipt;
        if (mailBtn) {
          var subject = encodeURIComponent('Quanthreum Onboarding Acknowledgment · ' + txid.slice(0, 12));
          var body = encodeURIComponent(latestReceipt);
          mailBtn.href = 'mailto:support@quanthreum.com?subject=' + subject + '&body=' + body;
        }
        if (receiptBox) receiptBox.hidden = false;
        if (receiptNote) receiptNote.textContent = 'Click Send via Email or copy this receipt to support@quanthreum.com.';
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
