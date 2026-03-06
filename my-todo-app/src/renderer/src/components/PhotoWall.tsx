import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import './PhotoWall.css'

import pet1 from '../assets/pets/pet_1_1772777207894.png'
import pet2 from '../assets/pets/pet_2_1772777224067.png'
import pet3 from '../assets/pets/pet_3_1772777237077.png'
import pet4 from '../assets/pets/pet_4_1772777258241.png'

const images = [pet1, pet2, pet3, pet4]

export default function PhotoWall() {
    const containerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!containerRef.current) return

        const scene = new THREE.Scene()

        // Set alpha to true to keep the background visible
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
        renderer.setSize(window.innerWidth, window.innerHeight)
        renderer.setPixelRatio(window.devicePixelRatio)
        containerRef.current.appendChild(renderer.domElement)

        const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000)
        camera.position.z = 6
        camera.position.y = 0.5

        // Carousel group
        const carousel = new THREE.Group()
        scene.add(carousel)

        const radius = 3.5 // Distance from center
        const total = images.length

        const materials: THREE.MeshBasicMaterial[] = []

        images.forEach((imgUrl, i) => {
            const texture = new THREE.Texture()
            const img = new Image()
            // To prevent potential CORS/CSP issues in Electron with local Vite dev server
            img.crossOrigin = 'anonymous'
            img.onload = () => {
                texture.image = img
                texture.colorSpace = THREE.SRGBColorSpace
                texture.needsUpdate = true
            }
            img.onerror = (e) => {
                console.error('Failed to load image:', imgUrl, e)
            }
            img.src = imgUrl

            const geometry = new THREE.PlaneGeometry(2.8, 2.8)

            const material = new THREE.MeshBasicMaterial({
                color: 0xffffff,
                map: texture,
                side: THREE.DoubleSide
            })
            materials.push(material)

            const plane = new THREE.Mesh(geometry, material)

            // Calculate angle
            const angle = (i / total) * Math.PI * 2
            plane.position.x = Math.sin(angle) * radius
            plane.position.z = Math.cos(angle) * radius

            // Make them face outward
            plane.rotation.y = angle

            // Add a nice white polaroid style frame around the image
            const frameGeo = new THREE.PlaneGeometry(2.95, 2.95)
            const frameMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
            const frame = new THREE.Mesh(frameGeo, frameMat)

            // slightly behind to avoid z-fighting
            frame.position.z = -0.01
            plane.add(frame)

            carousel.add(plane)
        })

        let isDragging = false
        let previousX = 0
        let targetRotation = 0

        const onPointerDown = (e: PointerEvent) => {
            // Don't intercept clicks on UI elements
            if ((e.target as HTMLElement).closest('.nav-container')) return

            isDragging = true
            previousX = e.clientX
            // change cursor
            document.body.style.cursor = 'grabbing'
        }

        const onPointerMove = (e: PointerEvent) => {
            if (isDragging) {
                const deltaX = e.clientX - previousX
                targetRotation += deltaX * 0.005
                previousX = e.clientX
            }
        }

        const onPointerUp = () => {
            isDragging = false
            document.body.style.cursor = 'default'
        }

        window.addEventListener('pointerdown', onPointerDown)
        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', onPointerUp)

        // Auto rotation base speed
        const baseSpeed = 0.002

        let animationFrameId: number
        const animate = () => {
            animationFrameId = requestAnimationFrame(animate)

            if (!isDragging) {
                // Gently continue rotating when not holding
                targetRotation += baseSpeed
            }

            // Smooth interpolation for inertia effect
            carousel.rotation.y += (targetRotation - carousel.rotation.y) * 0.1

            // Add a slight bobbing effect to the whole carousel
            carousel.position.y = Math.sin(Date.now() * 0.001) * 0.1

            renderer.render(scene, camera)
        }

        animate()

        const handleResize = () => {
            camera.aspect = window.innerWidth / window.innerHeight
            camera.updateProjectionMatrix()
            renderer.setSize(window.innerWidth, window.innerHeight)
        }
        window.addEventListener('resize', handleResize)

        return () => {
            window.removeEventListener('resize', handleResize)
            window.removeEventListener('pointerdown', onPointerDown)
            window.removeEventListener('pointermove', onPointerMove)
            window.removeEventListener('pointerup', onPointerUp)
            cancelAnimationFrame(animationFrameId)
            materials.forEach(m => m.dispose())
            if (containerRef.current) {
                containerRef.current.removeChild(renderer.domElement)
            }
            renderer.dispose()
            document.body.style.cursor = 'default'
        }
    }, [])

    return (
        <div className="photowall-container">
            <div className="photowall-tip">👈 拖拽或滑动可转动您的 3D 宠物相册 👉</div>
            <div ref={containerRef} className="photowall-canvas" />
            <img src={pet1} alt="debug" style={{ position: 'absolute', top: 0, left: 0, width: '100px', zIndex: 999 }} />
        </div>
    )
}
