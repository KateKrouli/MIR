const firstScreen = document.querySelector('.first-screen');
const cookieBanner = firstScreen?.querySelector('.coockie');
const cookieAcceptButton = cookieBanner?.querySelector('button');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const map = document.querySelector('#map');
const mapWalk = document.querySelector('#map-walk');
const finalSection = document.querySelector('#final');
const isResultPage = document.body.classList.contains('result-page');
const timelineScroll = finalSection?.querySelector('.timeline__scroll');
const timelineViewport = finalSection?.querySelector('.timeline');
const timelineTrack = finalSection?.querySelector('.timeline__wrapper');
const routeButton = firstScreen?.querySelector('.first-screen__button');
const mapButton = map?.querySelector('.map__button');
const placeFadeDuration = prefersReducedMotion.matches ? 0 : 300;
const markerFadeDuration = prefersReducedMotion.matches ? 0 : 500;
const preloaderFadeDuration = 1500;
const finishSearchDuration = 5000;
const finishMarkerCount = 7;
const finishPlace = {
  id: 'gum',
  type: 'finish',
  image: 'img/places/gum_circle.png',
  imageAlt: 'ГУМ-каток на Красной площади',
  name: 'ГУМ-каток',
  description: 'Зимний вечер на Красной площади',
  position: { x: 960, y: 615.6 },
};
const finishSearchMessage = 'Ищем, какая локация станет идеальным финалом вашего вечера…';
const finishFoundMessage = 'Нашли идеальный финал вашего вечера';
const cookieConsentStorageKey = 'mir-supreme-cookie-consent';
const selectedPlacesStorageKey = 'mir-supreme-selected-places';
const selectedPlaces = {
  walk: null,
  dinner: null,
};
let isSelectionTransitioning = false;
let placeFadeTimeout = null;
let markerFadeTimeout = null;
let finishSearchTimeout = null;
let finishSearchMarkers = [];
let timelineEntranceObserver = null;
let timelineFrame = null;
let timelineSecondStepTimeout = null;
if (firstScreen) {
  if (!(cookieBanner instanceof HTMLElement) || !(cookieAcceptButton instanceof HTMLButtonElement)) {
    throw new Error('The cookie consent banner or its button was not found.');
  }

  try {
    cookieBanner.hidden = window.localStorage.getItem(cookieConsentStorageKey) === 'accepted';
  } catch (error) {
    console.error('Unable to read saved cookie consent.', error);
  }

  cookieAcceptButton.addEventListener('click', () => {
    try {
      window.localStorage.setItem(cookieConsentStorageKey, 'accepted');
    } catch (error) {
      console.error('Unable to save cookie consent.', error);
    }

    cookieBanner.hidden = true;
  });
}
const cancelSelectionTransition = () => {
  window.clearTimeout(placeFadeTimeout);
  window.clearTimeout(markerFadeTimeout);
  window.clearTimeout(finishSearchTimeout);
  placeFadeTimeout = null;
  markerFadeTimeout = null;
  finishSearchTimeout = null;
  finishSearchMarkers.forEach((marker) => {
    marker.classList.remove('marker--active');
    marker.remove();
  });
  finishSearchMarkers = [];
  isSelectionTransitioning = false;
};
const activateWalkMarkers = () => {
  cancelSelectionTransition();
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      const markers = mapWalk?.querySelectorAll('.marker[data-type="walk"]') ?? [];
      if (markers.length === 0) {
        return;
      }

      markers.forEach((marker) => {
        marker.classList.remove('marker--selected', 'marker--preview-open');
      });
      selectedPlaces.walk = null;
      selectedPlaces.dinner = null;
      persistSelectedPlaces();
      if (mapWalk) {
        delete mapWalk.dataset.selectedWalkPlaceId;
        delete mapWalk.dataset.selectedWalkPlaceIndex;
        delete mapWalk.dataset.selectedDinnerPlaceId;
        delete mapWalk.dataset.selectedDinnerPlaceIndex;
      }
      mapWalk?.querySelectorAll('.marker[data-type="dinner"]').forEach((marker) => {
        marker.classList.remove('marker--active', 'marker--selected', 'marker--preview-open');
      });
      mapWalk?.querySelectorAll('.marker[data-type="finish"]').forEach((marker) => {
        marker.remove();
      });
      markers.forEach((marker) => {
        marker.classList.add('marker--active');
      });
      mapWalk?.classList.remove('map-walk--dinner-active', 'map-walk--finish-active');
      mapWalk?.classList.add('map-walk--content-active');
    });
  });
};
const resetWalkMarkers = () => {
  cancelSelectionTransition();
  mapWalk?.querySelectorAll(
    '.marker[data-type="walk"], .marker[data-type="dinner"], .marker[data-type="finish"]',
  ).forEach((marker) => {
    marker.classList.remove('marker--active', 'marker--selected', 'marker--preview-open');
    if (marker.dataset.type === 'finish') {
      marker.remove();
    }
  });
  mapWalk?.classList.remove(
    'map-walk--content-active',
    'map-walk--dinner-active',
    'map-walk--finish-active',
  );
  selectedPlaces.walk = null;
  selectedPlaces.dinner = null;
  persistSelectedPlaces();
  if (mapWalk) {
    delete mapWalk.dataset.selectedWalkPlaceId;
    delete mapWalk.dataset.selectedWalkPlaceIndex;
    delete mapWalk.dataset.selectedDinnerPlaceId;
    delete mapWalk.dataset.selectedDinnerPlaceIndex;
  }
};
const hasPlaceCoordinates = (place) => (
  Number.isFinite(place?.position?.x)
  && Number.isFinite(place?.position?.y)
);
const isValidPlace = (place) => Boolean(
  place
  && (typeof place.id === 'string' || Number.isFinite(place.id))
  && typeof place.type === 'string'
);
const clearSavedSelectedPlaces = () => {
  try {
    window.sessionStorage.removeItem(selectedPlacesStorageKey);
  } catch (error) {
    console.error('Unable to clear saved place selections.', error);
  }
};
const persistSelectedPlaces = () => {
  try {
    if (!selectedPlaces.walk && !selectedPlaces.dinner) {
      clearSavedSelectedPlaces();
      return;
    }

    window.sessionStorage.setItem(selectedPlacesStorageKey, JSON.stringify(selectedPlaces));
  } catch (error) {
    console.error('Unable to save selected places.', error);
  }
};
const restoreSelectedPlaces = () => {
  let savedSelection;
  try {
    savedSelection = window.sessionStorage.getItem(selectedPlacesStorageKey);
  } catch (error) {
    console.error('Unable to read saved place selections.', error);
    return;
  }
  if (!savedSelection) {
    return;
  }

  let parsedSelection;
  try {
    parsedSelection = JSON.parse(savedSelection);
  } catch (error) {
    console.error('Saved place selections contain invalid JSON.', error);
    clearSavedSelectedPlaces();
    return;
  }

  const isValidSelection = parsedSelection
    && typeof parsedSelection === 'object'
    && !Array.isArray(parsedSelection)
    && (parsedSelection.walk === null
      || (isValidPlace(parsedSelection.walk) && parsedSelection.walk.type === 'walk'))
    && (parsedSelection.dinner === null
      || (isValidPlace(parsedSelection.dinner) && parsedSelection.dinner.type === 'dinner'));
  if (!isValidSelection) {
    console.error('Saved place selections have an invalid format.');
    clearSavedSelectedPlaces();
    return;
  }

  selectedPlaces.walk = parsedSelection.walk;
  selectedPlaces.dinner = parsedSelection.dinner;
};
if (!isResultPage) {
  restoreSelectedPlaces();
}
const configureShareLinks = () => {
  const shareBlock = finalSection?.querySelector('.share-block');
  if (!shareBlock) {
    return;
  }

  const shareImageMeta = document.querySelector('meta[property="og:image"]');
  if (!(shareImageMeta instanceof HTMLMetaElement) || !shareImageMeta.content) {
    throw new Error('Share image metadata was not found.');
  }

  const shareImageUrl = new URL(shareImageMeta.content, window.location.href);
  const shareUrl = new URL(window.location.href);
  const isLocalPage = shareUrl.protocol === 'file:'
    || ['localhost', '127.0.0.1', '::1'].includes(shareUrl.hostname);
  if (isLocalPage) {
    shareUrl.href = new URL('result.html', `${shareImageUrl.origin}/`).href;
    shareUrl.search = window.location.search;
  }
  shareUrl.hash = '';
  const shareTitle = 'Соберите свой идеальный зимний вечер';
  const vkButton = shareBlock.querySelector('.share-block__button--vk');
  const maxButton = shareBlock.querySelector('.share-block__button--max');

  if (vkButton instanceof HTMLAnchorElement) {
    const vkShareUrl = new URL('https://vk.com/share.php');
    vkShareUrl.searchParams.set('url', shareUrl.href);
    vkShareUrl.searchParams.set('title', shareTitle);
    vkShareUrl.searchParams.set('image', shareImageUrl.href);
    vkButton.href = vkShareUrl.href;
  }

  if (maxButton instanceof HTMLAnchorElement) {
    const maxShareUrl = new URL('https://max.ru/:share');
    maxShareUrl.searchParams.set('text', `${shareTitle}\n${shareUrl.href}`);
    maxButton.href = maxShareUrl.href;
  }
};
configureShareLinks();

const configureShareBlockScroll = () => {
  const shareBlock = finalSection?.querySelector('.share-block');
  const productBlock = document.querySelector('.product-block');
  
  if (!shareBlock || !productBlock) {
    return;
  }

  shareBlock.addEventListener('click', (e) => {
    // Не скроллим если клик по ссылкам или кнопкам
    if (e.target.closest('a')) {
      return;
    }
    
    productBlock.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
};

configureShareBlockScroll();

const getDemoPosition = (index, count) => {
  const columns = Math.min(6, count);
  const rows = Math.ceil(count / columns);
  const column = index % columns;
  const row = Math.floor(index / columns);

  return {
    x: Math.round(columns === 1 ? 960 : 360 + (column / (columns - 1)) * 1200),
    y: Math.round(rows === 1 ? 540 : 300 + (row / (rows - 1)) * 500),
  };
};
const createPlaceMarker = (place, position, placeIndex) => {
  if (!isValidPlace(place) || !hasPlaceCoordinates({ position })) {
    throw new TypeError('Place markers require an id, type, and numeric coordinates.');
  }

  const hasImage = typeof place.image === 'string' && place.image.length > 0;
  const marker = document.createElement('div');
  marker.className = 'marker';
  marker.dataset.type = place.type;
  marker.dataset.number = String(place.id);
  marker.dataset.placeIndex = String(placeIndex);
  if (hasImage) {
    marker.dataset.image = place.image;
  }
  marker.style.left = `${(position.x / 1920) * 100}%`;
  marker.style.top = `${(position.y / 1080) * 100}%`;

  const markerContainer = document.createElement('div');
  markerContainer.className = 'marker__container';

  const preview = document.createElement('div');
  preview.className = 'place';
  preview.dataset.place = String(place.id);
  if (hasImage) {
    preview.dataset.image = place.image;
  }

  const container = document.createElement('div');
  container.className = 'place__container';

  const imageContainer = document.createElement('div');
  imageContainer.className = hasImage
    ? 'place__image'
    : 'place__image place__image--placeholder';
  if (hasImage) {
    const image = document.createElement('img');
    image.src = place.image;
    image.alt = typeof place.imageAlt === 'string' ? place.imageAlt : '';
    imageContainer.append(image);
  }
  const button = document.createElement('div');
  button.className = 'place__button';
  button.textContent = '+';
  imageContainer.append(button);

  const info = document.createElement('div');
  info.className = 'place__info';
  const name = document.createElement('div');
  name.className = 'place__name';
  name.textContent = typeof place.name === 'string' ? place.name : '';
  const description = document.createElement('div');
  description.className = 'place__description';
  description.textContent = typeof place.description === 'string' ? place.description : '';
  info.append(name, description);

  container.append(imageContainer, info);
  preview.append(container);
  markerContainer.append(preview);
  marker.append(markerContainer);
  return marker;
};
const loadPlaces = async () => {
  const places = window.MIR_SUPREME_PLACES;
  if (!Array.isArray(places)) {
    throw new TypeError('Expected window.MIR_SUPREME_PLACES to contain an array.');
  }

  const markerContainer = mapWalk?.querySelector('[data-map-places]');
  if (!markerContainer) {
    throw new Error('Map places container was not found.');
  }

  const skippedIndexes = [];
  const validPlaces = places.flatMap((place, index) => {
    if (!isValidPlace(place)) {
      skippedIndexes.push(index);
      return [];
    }

    return [{ place, index }];
  });
  const missingPositionCount = validPlaces.filter(({ place }) => !hasPlaceCoordinates(place)).length;
  let demoPositionIndex = 0;
  const markers = validPlaces.map(({ place, index }) => {
    const position = hasPlaceCoordinates(place)
      ? place.position
      : getDemoPosition(demoPositionIndex++, missingPositionCount);
    return createPlaceMarker(place, position, index);
  });
  markerContainer.replaceChildren(...markers);
  if (skippedIndexes.length > 0) {
    console.warn(
      `Skipped place entries at indexes ${skippedIndexes.join(', ')}: marker identifiers are required.`,
    );
  }

  if (map?.classList.contains('map--walk-active')) {
    activateWalkMarkers();
  }
};
const createFinishMarkers = () => {
  const markerContainer = mapWalk?.querySelector('[data-map-places]');
  if (!markerContainer) {
    throw new Error('Map places container was not found.');
  }

  return Array.from({ length: finishMarkerCount }, (_, index) => {
    const marker = document.createElement('div');
    marker.className = 'marker marker--finish';
    marker.dataset.type = 'finish';
    marker.dataset.number = String(index + 1);
    marker.style.left = `${((180 + Math.random() * 1560) / 1920) * 100}%`;
    marker.style.top = `${((180 + Math.random() * 660) / 1080) * 100}%`;
    return marker;
  });
};
const createFinishPlaceMarker = () => {
  const marker = createPlaceMarker(finishPlace, finishPlace.position, -1);
  marker.classList.add('marker--destination');
  marker.style.left = '50%';
  marker.style.top = '57%';
  return marker;
};
const setFinishFooterMessage = (message) => {
  const footerText = mapWalk?.querySelector('.map__footer--finish .map__footer-text');
  if (!(footerText instanceof HTMLElement)) {
    throw new Error('The finish-stage message was not found.');
  }

  // Плавный переход текста с opacity
  footerText.style.transition = 'opacity 0.6s ease-in-out';
  footerText.style.opacity = '0';
  
  window.setTimeout(() => {
    footerText.textContent = message;
    footerText.style.opacity = '1';
  }, 300);
};
const renderTimelinePlace = (timelineType, place) => {
  const card = finalSection?.querySelector(`.timeline__item--${timelineType}`);
  if (!card) {
    throw new Error(`Timeline card "${timelineType}" was not found.`);
  }

  const imageContainer = card.querySelector('.timeline__image');
  if (!(imageContainer instanceof HTMLElement)) {
    throw new Error(`Timeline image container "${timelineType}" was not found.`);
  }

  const imageSource = typeof place?.['image-full'] === 'string' && place['image-full']
    ? place['image-full']
    : typeof place?.image === 'string'
      ? place.image
      : '';
  imageContainer.replaceChildren();
  if (imageSource) {
    const image = document.createElement('img');
    image.src = imageSource;
    image.alt = typeof place.imageAlt === 'string' ? place.imageAlt : '';
    imageContainer.classList.remove('timeline__image--placeholder');
    imageContainer.removeAttribute('role');
    imageContainer.removeAttribute('aria-label');
    imageContainer.append(image);
  } else {
    const placeholder = document.createElement('span');
    placeholder.className = 'timeline__image-placeholder';
    placeholder.textContent = 'Изображение скоро появится';
    imageContainer.classList.add('timeline__image--placeholder');
    imageContainer.setAttribute('role', 'img');
    imageContainer.setAttribute('aria-label', placeholder.textContent);
    imageContainer.append(placeholder);
  }

  const fields = {
    name: place?.name,
    location: place?.location,
    description: place?.description,
    'text-1': place?.['text-1'],
    'text-2': place?.['text-2'],
  };
  Object.entries(fields).forEach(([fieldName, value]) => {
    const field = card.querySelector(`[data-timeline-field="${fieldName}"]`);
    if (!field) {
      throw new Error(`Timeline field "${fieldName}" was not found.`);
    }

    field.textContent = typeof value === 'string' ? value : '';
    field.hidden = field.textContent.trim().length === 0;
  });

  const details = card.querySelector('.timeline__dop');
  if (!details) {
    throw new Error(`Timeline details "${timelineType}" were not found.`);
  }
  details.hidden = typeof fields['text-2'] !== 'string' || fields['text-2'].trim().length === 0;
};
const renderTimeline = () => {
  renderTimelinePlace('walk', selectedPlaces.walk);
  renderTimelinePlace('dining', selectedPlaces.dinner);
};
const revealTimelineSteps = () => {
  if (!timelineViewport?.classList.contains('timeline--entered')) {
    return;
  }

  const revealThreshold = timelineViewport.getBoundingClientRect().left
    + timelineViewport.clientWidth * 0.8;
  finalSection?.querySelectorAll(
    '.timeline__top [data-timeline-step], .timeline__content [data-timeline-step]',
  ).forEach((element) => {
    if (
      element.dataset.timelineStep === '1'
      || element.dataset.timelineStep === '2'
      || element.classList.contains('is-visible')
    ) {
      return;
    }

    const bounds = element.getBoundingClientRect();
    if (bounds.left + bounds.width / 2 <= revealThreshold) {
      element.classList.add('is-visible');
    }
  });
};
const updateTimelinePosition = () => {
  if (!timelineScroll || !timelineViewport || !timelineTrack) {
    return;
  }

  if (
    prefersReducedMotion.matches
    || !finalSection?.classList.contains('final--active')
  ) {
    timelineTrack.style.transform = '';
    return;
  }

  const horizontalDistance = Math.max(0, timelineTrack.scrollWidth - timelineViewport.clientWidth);
  const verticalDistance = timelineScroll.offsetHeight - window.innerHeight;
  const scrollStart = window.scrollY + timelineScroll.getBoundingClientRect().top;
  const progress = verticalDistance > 0
    ? Math.max(0, Math.min(1, (window.scrollY - scrollStart) / verticalDistance))
    : 0;
  timelineTrack.style.transform = `translateX(${-horizontalDistance * progress}px)`;
  revealTimelineSteps();
};
const updateTimelineGeometry = () => {
  if (!timelineScroll || !timelineViewport || !timelineTrack) {
    return;
  }

  if (prefersReducedMotion.matches) {
    timelineScroll.style.height = '';
    timelineTrack.style.transform = '';
    return;
  }

  const horizontalDistance = Math.max(0, timelineTrack.scrollWidth - timelineViewport.clientWidth);
  const timelineTrackHeight = timelineTrack.offsetHeight
    + Number.parseFloat(window.getComputedStyle(timelineTrack).marginTop);
  const scrollViewportHeight = Math.max(window.innerHeight, timelineTrackHeight);
  timelineScroll.style.height = `${scrollViewportHeight + horizontalDistance}px`;
  updateTimelinePosition();
};
const setupTimelineAnimations = () => {
  if (!finalSection || !timelineViewport) {
    return;
  }

  timelineEntranceObserver?.disconnect();
  window.clearTimeout(timelineSecondStepTimeout);
  timelineSecondStepTimeout = null;
  timelineViewport.classList.remove('timeline--entered');

  const stepElements = finalSection.querySelectorAll(
    '.timeline__top [data-timeline-step], .timeline__content [data-timeline-step]',
  );
  stepElements.forEach((element) => {
    element.classList.remove('is-visible');
  });

  if (prefersReducedMotion.matches || !('IntersectionObserver' in window)) {
    timelineViewport.classList.add('timeline--entered');
    stepElements.forEach((element) => {
      element.classList.add('is-visible');
    });
    return;
  }

  timelineEntranceObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        timelineViewport.classList.add('timeline--entered');
        finalSection.querySelectorAll(
          '.timeline__top [data-timeline-step="1"], .timeline__content [data-timeline-step="1"]',
        ).forEach((element) => {
          element.classList.add('is-visible');
        });
        timelineSecondStepTimeout = window.setTimeout(() => {
          finalSection.querySelectorAll(
            '.timeline__top [data-timeline-step="2"], .timeline__content [data-timeline-step="2"]',
          ).forEach((element) => {
            element.classList.add('is-visible');
          });
          timelineSecondStepTimeout = null;
        }, 2550);
        revealTimelineSteps();
        observer.disconnect();
      }
    });
  }, { threshold: 0.1 });
  timelineEntranceObserver.observe(timelineViewport);
};
const scheduleTimelineUpdate = () => {
  if (timelineFrame !== null) {
    return;
  }

  timelineFrame = window.requestAnimationFrame(() => {
    timelineFrame = null;
    updateTimelinePosition();
  });
};
const getPlaceOrdinal = (type, placeIndex) => {
  const places = window.MIR_SUPREME_PLACES;
  if (
    !Array.isArray(places)
    || !Number.isInteger(placeIndex)
    || placeIndex < 0
    || places[placeIndex]?.type !== type
  ) {
    throw new Error(`Unable to resolve the selected ${type} place.`);
  }

  return places.slice(0, placeIndex + 1).filter((place) => place.type === type).length;
};
const openResultPage = () => {
  finishSearchMarkers.forEach((marker) => {
    marker.classList.remove('marker--active');
    marker.remove();
  });
  finishSearchMarkers = [];
  finishSearchTimeout = null;
  const resultUrl = new URL('result.html', window.location.href);
  resultUrl.searchParams.set(
    'walk',
    String(getPlaceOrdinal('walk', Number(mapWalk?.dataset.selectedWalkPlaceIndex))),
  );
  resultUrl.searchParams.set(
    'rest',
    String(getPlaceOrdinal('dinner', Number(mapWalk?.dataset.selectedDinnerPlaceIndex))),
  );
  window.location.assign(resultUrl.href);
};
const startFinishSearch = (markers) => {
  finishSearchMarkers = markers;
  const revealFinishPlace = () => {
    finishSearchTimeout = null;
    markers.forEach((marker) => {
      marker.classList.remove('marker--active');
      marker.remove();
    });

    const markerContainer = mapWalk?.querySelector('[data-map-places]');
    if (!markerContainer) {
      throw new Error('Map places container was not found.');
    }

    const finishMarker = createFinishPlaceMarker();
    markerContainer.append(finishMarker);
    finishSearchMarkers = [finishMarker];
    setFinishFooterMessage(finishFoundMessage);
    window.requestAnimationFrame(() => {
      finishMarker.classList.add('marker--active', 'marker--preview-open');
    });
  };

  if (markers.length === 0) {
    revealFinishPlace();
    return;
  }

  if (prefersReducedMotion.matches) {
    revealFinishPlace();
    return;
  }

  const deadline = window.performance.now() + finishSearchDuration;
  let shuffledMarkers = [];
  let activeMarker = null;
  const activateNextMarker = () => {
    const remaining = deadline - window.performance.now();
    if (remaining <= 0) {
      revealFinishPlace();
      return;
    }

    if (shuffledMarkers.length === 0) {
      shuffledMarkers = [...markers];
      for (let index = shuffledMarkers.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [shuffledMarkers[index], shuffledMarkers[randomIndex]] = [
          shuffledMarkers[randomIndex],
          shuffledMarkers[index],
        ];
      }
    }

    activeMarker?.classList.remove('marker--active');
    activeMarker = shuffledMarkers.pop();
    activeMarker.classList.add('marker--active');
    finishSearchTimeout = window.setTimeout(
      activateNextMarker,
      Math.min(300, remaining),
    );
  };

  activateNextMarker();
};
const selectPlace = (marker) => {
  const type = marker.dataset.type;
  const stageClass = type === 'walk'
    ? 'map-walk--content-active'
    : type === 'dinner'
      ? 'map-walk--dinner-active'
      : null;
  if (
    !stageClass
    || !mapWalk?.classList.contains(stageClass)
    || isSelectionTransitioning
  ) {
    return;
  }

  const placeIndex = Number(marker.dataset.placeIndex);
  const places = window.MIR_SUPREME_PLACES;
  const place = Number.isInteger(placeIndex) && Array.isArray(places)
    ? places[placeIndex]
    : null;
  if (!isValidPlace(place) || place.type !== type) {
    console.error('Unable to record the selected place.');
    return;
  }

  isSelectionTransitioning = true;
  selectedPlaces[type] = place;
  persistSelectedPlaces();
  const datasetPrefix = `${type[0].toUpperCase()}${type.slice(1)}`;
  mapWalk.dataset[`selected${datasetPrefix}PlaceId`] = String(place.id);
  mapWalk.dataset[`selected${datasetPrefix}PlaceIndex`] = String(placeIndex);
  marker.classList.add('marker--selected');

  placeFadeTimeout = window.setTimeout(() => {
    placeFadeTimeout = null;
    if (!mapWalk.classList.contains(stageClass)) {
      isSelectionTransitioning = false;
      return;
    }

    mapWalk.querySelectorAll(`.marker[data-type="${type}"]`).forEach((placeMarker) => {
      placeMarker.classList.remove('marker--active');
    });

    markerFadeTimeout = window.setTimeout(() => {
      markerFadeTimeout = null;
      if (!mapWalk.classList.contains(stageClass)) {
        isSelectionTransitioning = false;
        return;
      }

      if (type === 'walk') {
        mapWalk.querySelectorAll('.marker[data-type="dinner"]').forEach((dinnerMarker) => {
          dinnerMarker.classList.add('marker--active');
        });
        mapWalk.classList.remove('map-walk--content-active', 'map-walk--finish-active');
        mapWalk.classList.add('map-walk--dinner-active');
      } else {
        const markerContainer = mapWalk.querySelector('[data-map-places]');
        if (!markerContainer) {
          throw new Error('Map places container was not found.');
        }

        setFinishFooterMessage(finishSearchMessage);
        const finishMarkers = createFinishMarkers();
        markerContainer.append(...finishMarkers);
        mapWalk.classList.remove('map-walk--content-active', 'map-walk--dinner-active');
        mapWalk.classList.add('map-walk--finish-active');
        startFinishSearch(finishMarkers);
      }

      isSelectionTransitioning = false;
    }, markerFadeDuration);
  }, placeFadeDuration);
};

if (
  firstScreen
  && (window.location.hash === '#map'
    || window.location.hash === '#map-walk'
    || window.location.hash === '#final')
) {
  firstScreen.classList.add('first-screen--hidden');
}

const getResultPlace = (params, key, type) => {
  const rawOrdinal = params.get(key);
  if (!rawOrdinal || !/^[1-9]\d*$/.test(rawOrdinal)) {
    return null;
  }

  const ordinal = Number(rawOrdinal);
  if (!Number.isSafeInteger(ordinal)) {
    return null;
  }

  return window.MIR_SUPREME_PLACES
    .filter((place) => place.type === type)[ordinal - 1] ?? null;
};
if (isResultPage) {
  const places = window.MIR_SUPREME_PLACES;
  if (!Array.isArray(places)) {
    throw new TypeError('Expected window.MIR_SUPREME_PLACES to contain an array.');
  }

  const resultParams = new URLSearchParams(window.location.search);
  const walkPlace = getResultPlace(resultParams, 'walk', 'walk');
  const dinnerPlace = getResultPlace(resultParams, 'rest', 'dinner');
  if (!walkPlace || !dinnerPlace || !finalSection) {
    console.error('The result URL must contain valid walk and rest place numbers.');
    window.location.replace('/');
  } else {
    selectedPlaces.walk = walkPlace;
    selectedPlaces.dinner = dinnerPlace;
    renderTimeline();
    finalSection.classList.add('final--active');
    window.requestAnimationFrame(() => {
      updateTimelineGeometry();
      setupTimelineAnimations();
    });
  }
} else if (window.location.hash === '#final') {
  window.location.replace(new URL('./', window.location.href).href);
}

window.addEventListener('scroll', scheduleTimelineUpdate, { passive: true });
window.addEventListener('resize', () => {
  if (finalSection?.classList.contains('final--active')) {
    updateTimelineGeometry();
  }
});

if (firstScreen) {
  const activateFirstScreen = () => {
    firstScreen.classList.remove('first-screen--preload', 'first-screen--preloader-exit');
    firstScreen.classList.add('first-screen--scene-active');
  };

  if (prefersReducedMotion.matches) {
    activateFirstScreen();
  } else {
    window.setTimeout(() => {
      firstScreen.classList.add('first-screen--preloader-exit');
      window.setTimeout(activateFirstScreen, preloaderFadeDuration);
    }, 5400);
  }
}

if (map) {
  if (window.location.hash === '#map-walk') {
    map.classList.add('map--active', 'map--walk-active');
    activateWalkMarkers();
  } else if (window.location.hash === '#map') {
    map.classList.add('map--active');
  }

  routeButton?.addEventListener('click', (event) => {
    event.preventDefault();

    if (firstScreen.classList.contains('first-screen--map-transition')) {
      return;
    }

    firstScreen.classList.add('first-screen--map-transition');
    window.setTimeout(() => {
      map.classList.add('map--active');
      window.history.pushState(null, '', '#map');
      firstScreen.classList.add('first-screen--hidden');
    }, prefersReducedMotion.matches ? 0 : 700);
  });

  mapButton?.addEventListener('click', (event) => {
    event.preventDefault();

    if (!mapWalk) {
      return;
    }

    map.classList.add('map--walk-active');
    window.history.pushState(null, '', '#map-walk');
    window.setTimeout(() => {
      if (map.classList.contains('map--walk-active')) {
        activateWalkMarkers();
      }
    }, prefersReducedMotion.matches ? 0 : 800);
  });
}

if (mapWalk) {
  const markerContainer = mapWalk.querySelector('[data-map-places]');
  markerContainer?.addEventListener('click', (event) => {
    const target = event.target;
    const marker = target instanceof Element
      ? target.closest(
        '.marker[data-type="walk"], .marker[data-type="dinner"], .marker[data-type="finish"].marker--destination',
      )
      : null;
    if (!marker) {
      return;
    }

    const bounds = marker.getBoundingClientRect();
    const clickedMarker = event.clientX >= bounds.left
      && event.clientX <= bounds.right
      && event.clientY >= bounds.top
      && event.clientY <= bounds.bottom;
    const placeButton = target instanceof Element ? target.closest('.place__button') : null;
    const clickedVisiblePlaceButton = placeButton
      && Number.parseFloat(window.getComputedStyle(placeButton).opacity) > 0.5;
    if (
      clickedMarker
      && !marker.classList.contains('marker--preview-open')
      && !clickedVisiblePlaceButton
    ) {
      // Remove preview-open from all other markers
      markerContainer?.querySelectorAll('.marker--preview-open').forEach((m) => {
        if (m !== marker) {
          m.classList.remove('marker--preview-open');
        }
      });
      marker.classList.add('marker--preview-open');
      return;
    }

    if (target instanceof Element && target.closest('.place')) {
      if (marker.dataset.type === 'finish') {
        if (clickedVisiblePlaceButton) {
          openResultPage();
        }
        return;
      }

      // Remove preview-open from all markers first
      markerContainer?.querySelectorAll('.marker--preview-open').forEach((m) => {
        m.classList.remove('marker--preview-open');
      });
      selectPlace(marker);
    }
  });
  markerContainer?.addEventListener('pointerout', (event) => {
    const target = event.target;
    const marker = target instanceof Element
      ? target.closest(
        '.marker[data-type="walk"], .marker[data-type="dinner"], .marker[data-type="finish"].marker--destination',
      )
      : null;
    if (
      marker
      && marker.dataset.type !== 'finish'
      && !(event.relatedTarget instanceof Node && marker.contains(event.relatedTarget))
    ) {
      marker.classList.remove('marker--preview-open');
    }
  });

  loadPlaces().catch((error) => {
    console.error('Unable to render map places.', error);
  });
}

window.addEventListener('popstate', () => {
  const hash = window.location.hash;
  if (!isResultPage && hash === '#final') {
    window.location.replace(new URL('./', window.location.href).href);
    return;
  }

  const isFinalActive = isResultPage || hash === '#final';
  map?.classList.toggle('map--active', hash === '#map' || hash === '#map-walk');
  map?.classList.toggle('map--walk-active', hash === '#map-walk');
  map?.classList.toggle('map--final-transition', hash === '#final');
  finalSection?.classList.toggle('final--active', isFinalActive);

  if (hash === '#map-walk') {
    activateWalkMarkers();
  } else if (!isResultPage && hash !== '#final') {
    resetWalkMarkers();
  }

  if (isFinalActive) {
    window.requestAnimationFrame(() => {
      updateTimelineGeometry();
      setupTimelineAnimations();
    });
  } else {
    timelineEntranceObserver?.disconnect();
    window.clearTimeout(timelineSecondStepTimeout);
    timelineSecondStepTimeout = null;
    if (timelineTrack) {
      timelineTrack.style.transform = '';
    }
  }

  if (!isResultPage && hash !== '#map' && hash !== '#map-walk' && hash !== '#final') {
    firstScreen?.classList.remove('first-screen--hidden', 'first-screen--map-transition');
  } else if (!isResultPage) {
    firstScreen?.classList.add('first-screen--hidden');
  }
});

if (firstScreen) {
  const preloaderGlitterHost = firstScreen.querySelector('.first-screen__glitter--preloader');
  const sceneGlitterHost = firstScreen.querySelector('.first-screen__glitter--scene');

  if (!(preloaderGlitterHost instanceof HTMLElement) || !(sceneGlitterHost instanceof HTMLElement)) {
    throw new Error('A first-screen glitter host was not found.');
  }

  if (typeof window.mountMirGlitter !== 'function') {
    throw new Error('The Mir glitter renderer was not loaded.');
  }

  const preloaderGlitter = prefersReducedMotion.matches
    ? null
    : window.mountMirGlitter(preloaderGlitterHost);
  window.mountMirGlitter(sceneGlitterHost);

  if (preloaderGlitter) {
    const preloader = firstScreen.querySelector('.first-screen__preloader');

    if (!(preloader instanceof HTMLElement)) {
      throw new Error('The first-screen preloader was not found.');
    }

    preloader.addEventListener('transitionend', (event) => {
      if (event.target === preloader && event.propertyName === 'opacity') {
        preloaderGlitter.destroy();
      }
    }, { once: true });
  }
}

// to-top button scroll handler
const toTopButton = document.querySelector('.to-top');
if (toTopButton) {
  toTopButton.addEventListener('click', (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}