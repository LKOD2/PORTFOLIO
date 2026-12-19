// Escena 3D del inicio: un núcleo líquido rodeado de una red de nodos y anillos
// de "paquetes de datos" en órbita. Sigue al cursor, se agita al pasar el mouse
// por encima, late al hacer clic y toma los colores del tema (claro, oscuro, colores).

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const cont = document.getElementById('hero-3d');
if (cont) {
    try {
        iniciar(cont);
    } catch (e) {
        // Sin WebGL queda el círculo de color de respaldo (CSS)
        console.warn('Escena 3D desactivada:', e);
    }
}

function iniciar(cont) {
    const canvas = cont.querySelector('canvas');
    const movimientoReducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pantallaChica = innerWidth < 650;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, pantallaChica ? 1.5 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.z = 8;

    // Reflejos suaves de estudio para el material brillante
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const grupo = new THREE.Group();
    scene.add(grupo);

    // ---------- Núcleo líquido ----------
    const RADIO = 1.3;
    let geoNucleo = new THREE.IcosahedronGeometry(1, pantallaChica ? 18 : 28);
    geoNucleo.deleteAttribute('normal');
    geoNucleo.deleteAttribute('uv');
    geoNucleo = mergeVertices(geoNucleo); // indexada: normales suaves y menos vértices
    const posiciones = geoNucleo.attributes.position;
    const direcciones = Float32Array.from(posiciones.array); // vértices de la esfera unitaria

    const matNucleo = new THREE.MeshPhysicalMaterial({
        metalness: 0.15,
        roughness: 0.15,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        iridescence: 0.6,
        iridescenceIOR: 1.35,
    });
    const nucleo = new THREE.Mesh(geoNucleo, matNucleo);
    grupo.add(nucleo);

    // ---------- Red de nodos ----------
    const geoRed = new THREE.IcosahedronGeometry(1.9, 1);
    const matLineas = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.3 });
    const red = new THREE.LineSegments(new THREE.EdgesGeometry(geoRed), matLineas);

    const geoNodos = mergeVertices(new THREE.BufferGeometry().setAttribute('position', geoRed.attributes.position));
    const matNodos = new THREE.PointsMaterial({ size: 0.09, sizeAttenuation: true, transparent: true, opacity: 0.9 });
    const nodos = new THREE.Points(geoNodos, matNodos);

    const capaRed = new THREE.Group();
    capaRed.add(red, nodos);
    grupo.add(capaRed);

    // ---------- Anillos de paquetes ----------
    const anillos = [
        { radio: 2.1, cantidad: 22, velocidad: 0.35, inclinacion: [1.2, 0.2, 0] },
        { radio: 2.22, cantidad: 16, velocidad: -0.25, inclinacion: [0.5, 0.9, 0.3] },
        { radio: 1.98, cantidad: 12, velocidad: 0.5, inclinacion: [-0.4, -0.6, 0.8] },
    ];
    const matPaquetes = new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.35 });
    const geoPaquete = new THREE.BoxGeometry(0.075, 0.075, 0.075);
    const aux = new THREE.Object3D();

    for (const a of anillos) {
        a.malla = new THREE.InstancedMesh(geoPaquete, matPaquetes, a.cantidad);
        a.pivote = new THREE.Group();
        a.pivote.rotation.set(...a.inclinacion);
        a.pivote.add(a.malla);
        grupo.add(a.pivote);
    }

    // ---------- Colores del tema ----------
    const blanco = new THREE.Color('#ffffff');
    function aplicarTema() {
        const css = getComputedStyle(document.body);
        const resalte = new THREE.Color(css.getPropertyValue('--color-resalte').trim() || '#007bff');
        const oscuro = document.body.classList.contains('dark');
        const colorido = document.body.classList.contains('colorful');

        if (colorido) {
            // Sobre el fondo animado: un núcleo perlado que toma los colores del fondo
            matNucleo.color.set('#f4f7ff');
            matNucleo.iridescence = 1;
            matLineas.color.copy(blanco);
            matNodos.color.copy(blanco);
            matPaquetes.color.copy(blanco);
        } else {
            matNucleo.color.copy(resalte);
            matNucleo.iridescence = 0.6;
            const claro = resalte.clone().lerp(blanco, oscuro ? 0.45 : 0.1);
            matLineas.color.copy(claro);
            matNodos.color.copy(claro);
            matPaquetes.color.copy(resalte.clone().lerp(blanco, oscuro ? 0.6 : 0.25));
        }
        matLineas.opacity = oscuro || colorido ? 0.4 : 0.3;
    }
    aplicarTema();
    new MutationObserver(aplicarTema).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    // ---------- Interacción ----------
    const puntero = { x: 0, y: 0 };
    let energia = 0, energiaObjetivo = 0;
    let latido = 0;

    addEventListener('pointermove', (e) => {
        puntero.x = (e.clientX / innerWidth) * 2 - 1;
        puntero.y = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    cont.addEventListener('pointerenter', () => { energiaObjetivo = 1; });
    cont.addEventListener('pointerleave', () => { energiaObjetivo = 0; });
    cont.addEventListener('click', () => { latido = 1; });

    // ---------- Tamaño y visibilidad ----------
    function ajustarTamano() {
        const { width, height } = cont.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(ajustarTamano).observe(cont);
    ajustarTamano();

    let visible = true;
    new IntersectionObserver(([entrada]) => { visible = entrada.isIntersecting; }).observe(cont);

    // ---------- Animación ----------
    const reloj = new THREE.Clock();
    const velocidad = movimientoReducido ? 0.25 : 1;
    let t = 0;

    function deformarNucleo(t) {
        const amplitud = 0.11 + 0.1 * energia;
        const arr = posiciones.array;
        for (let i = 0; i < arr.length; i += 3) {
            const x = direcciones[i], y = direcciones[i + 1], z = direcciones[i + 2];
            const ruido =
                0.6 * Math.sin(x * 2.1 + t) * Math.cos(y * 2.3 + t * 0.8) +
                0.4 * Math.sin(z * 3.7 + t * 1.2 + x * 1.5) +
                0.25 * energia * Math.sin((x + y + z) * 6 + t * 3);
            const r = RADIO * (1 + amplitud * ruido);
            arr[i] = x * r;
            arr[i + 1] = y * r;
            arr[i + 2] = z * r;
        }
        posiciones.needsUpdate = true;
        geoNucleo.computeVertexNormals();
    }

    function cuadro() {
        requestAnimationFrame(cuadro);
        const dt = Math.min(reloj.getDelta(), 0.05);
        if (!visible || document.hidden) return;

        t += dt * velocidad * (1 + energia * 0.8);
        energia += (energiaObjetivo - energia) * 0.06;
        latido = Math.max(0, latido - dt * 1.6);

        deformarNucleo(t);

        // Late al hacer clic: crece y vuelve con rebote
        const pulso = Math.sin(latido * Math.PI) * latido;
        nucleo.scale.setScalar(1 + 0.18 * pulso);
        capaRed.scale.setScalar(1 + 0.08 * pulso);

        // Gira solo y se inclina hacia el cursor
        const giro = t * 0.15;
        grupo.rotation.y += (giro + puntero.x * 0.6 - grupo.rotation.y) * 0.05;
        grupo.rotation.x += (puntero.y * 0.4 - grupo.rotation.x) * 0.05;
        capaRed.rotation.y = -t * 0.12 + latido * 1.5;
        capaRed.rotation.z = t * 0.05;

        for (const a of anillos) {
            for (let i = 0; i < a.cantidad; i++) {
                const ang = (i / a.cantidad) * Math.PI * 2 + t * a.velocidad;
                const ondula = Math.sin(ang * 3 + t) * 0.06;
                aux.position.set(Math.cos(ang) * (a.radio + ondula), Math.sin(ang * 2 + t) * 0.05, Math.sin(ang) * (a.radio + ondula));
                aux.rotation.set(t + i, t * 0.7 + i, 0);
                aux.updateMatrix();
                a.malla.setMatrixAt(i, aux.matrix);
            }
            a.malla.instanceMatrix.needsUpdate = true;
        }

        renderer.render(scene, camera);
        if (!cont.classList.contains('listo')) cont.classList.add('listo');
    }
    cuadro();
}
