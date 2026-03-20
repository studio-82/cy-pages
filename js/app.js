/* ========================================
   YUMMY DELIGHTS - App Controller
   Multi-step waitlist flow with animations
   ======================================== */

var app = (function () {
  var currentStep = 'welcome';
  var email = '';
  var preference = '';
  var isTransitioning = false;

  // State file path for session persistence
  var STATE_FILE = 'sessionState.json';

  function init() {
    // Start the drops renderer
    DropsRenderer.init();

    // Restore state if available
    restoreState();

    // Add mouse interaction with drops
    document.addEventListener('mousemove', function (e) {
      var nx = e.clientX / window.innerWidth;
      var ny = 1 - (e.clientY / window.innerHeight);
      DropsRenderer.nudge(nx, ny, 0.001);
    });

    // Add touch interaction
    document.addEventListener('touchmove', function (e) {
      if (e.touches.length > 0) {
        var nx = e.touches[0].clientX / window.innerWidth;
        var ny = 1 - (e.touches[0].clientY / window.innerHeight);
        DropsRenderer.nudge(nx, ny, 0.002);
      }
    });

    // Ripple effect on buttons
    document.querySelectorAll('.btn-primary').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        var rect = btn.getBoundingClientRect();
        var rx = ((e.clientX - rect.left) / rect.width * 100) + '%';
        var ry = ((e.clientY - rect.top) / rect.height * 100) + '%';
        btn.style.setProperty('--rx', rx);
        btn.style.setProperty('--ry', ry);
        btn.classList.remove('ripple');
        void btn.offsetWidth;
        btn.classList.add('ripple');
        setTimeout(function () { btn.classList.remove('ripple'); }, 800);
      });
    });

    // Email input enter key
    var emailInput = document.getElementById('email-input');
    if (emailInput) {
      emailInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitEmail();
        }
      });
    }
  }

  function goToStep(stepName) {
    if (isTransitioning || stepName === currentStep) return;
    isTransitioning = true;

    var currentEl = document.getElementById('step-' + currentStep);
    var nextEl = document.getElementById('step-' + stepName);

    if (!currentEl || !nextEl) { isTransitioning = false; return; }

    // Nudge the drops on transition
    DropsRenderer.nudge(0.5, 0.5, 0.004);

    // Exit current step
    currentEl.classList.remove('active');
    currentEl.classList.add('exiting');

    // After exit animation completes
    setTimeout(function () {
      currentEl.classList.remove('exiting');
      currentEl.style.opacity = '0';
      currentEl.style.visibility = 'hidden';

      // Enter new step
      nextEl.style.opacity = '';
      nextEl.style.visibility = '';
      nextEl.classList.add('entering');

      currentStep = stepName;
      saveState();

      // Focus email input if going to email step
      if (stepName === 'email') {
        setTimeout(function () {
          var input = document.getElementById('email-input');
          if (input) input.focus();
        }, 400);
      }

      // After enter animation
      setTimeout(function () {
        nextEl.classList.remove('entering');
        nextEl.classList.add('active');
        isTransitioning = false;
      }, 650);

    }, 500);
  }

  function submitEmail() {
    var input = document.getElementById('email-input');
    var val = (input.value || '').trim();

    // Simple email validation
    if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      var group = input.closest('.input-group');
      group.classList.remove('shake');
      void group.offsetWidth;
      group.classList.add('shake');
      input.focus();
      return;
    }

    email = val;
    goToStep('preference');
  }

  function selectPreference(pref) {
    if (isTransitioning) return;
    preference = pref;

    // Visual selection
    document.querySelectorAll('.pref-card').forEach(function (card) {
      card.classList.remove('selected');
    });
    var selectedCard = document.querySelector('.pref-card[data-pref="' + pref + '"]');
    if (selectedCard) selectedCard.classList.add('selected');

    // Celebrate
    DropsRenderer.excite();

    // Save to waitlist
    if (typeof joinWaitlist === 'function') {
      joinWaitlist(email, preference);
    }

    // Go to thanks after brief delay
    setTimeout(function () {
      goToStep('thanks');
    }, 600);
  }

  // -- State Persistence --
  function saveState() {
    var state = {
      currentStep: currentStep,
      email: email,
      preference: preference,
      timestamp: new Date().toISOString()
    };

    if (window.AgentBrowserStorage) {
      AgentBrowserStorage.write(STATE_FILE, state).catch(function () {});
    }
  }

  function restoreState() {
    if (!window.AgentBrowserStorage) return;

    AgentBrowserStorage.read(STATE_FILE).then(function (state) {
      if (!state || !state.currentStep) return;

      // Restore data
      email = state.email || '';
      preference = state.preference || '';

      // If they were past welcome, restore position
      if (state.currentStep !== 'welcome' && state.currentStep !== currentStep) {
        var emailInput = document.getElementById('email-input');
        if (emailInput && email) emailInput.value = email;

        // Jump directly to the saved step (no animation)
        var welcomeEl = document.getElementById('step-welcome');
        welcomeEl.classList.remove('active');
        welcomeEl.style.opacity = '0';
        welcomeEl.style.visibility = 'hidden';

        var targetEl = document.getElementById('step-' + state.currentStep);
        if (targetEl) {
          targetEl.classList.add('active');
          targetEl.style.opacity = '';
          targetEl.style.visibility = '';
          currentStep = state.currentStep;
        }
      }
    }).catch(function () {});
  }

  // Initialize on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function reset() {
    email = '';
    preference = '';
    var emailInput = document.getElementById('email-input');
    if (emailInput) emailInput.value = '';
    document.querySelectorAll('.pref-card').forEach(function (card) {
      card.classList.remove('selected');
    });
    goToStep('welcome');
  }

  return {
    goToStep: goToStep,
    submitEmail: submitEmail,
    selectPreference: selectPreference,
    reset: reset
  };
})();
