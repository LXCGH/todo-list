import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import './Background.css'

export default function Background() {
    const threeRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        // --- THREE.JS BACKGROUND STARS ---
        if (!threeRef.current) return

        const scene = new THREE.Scene()
        // A dark blue/black background color
        scene.background = new THREE.Color('#050914')

        const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000)
        const renderer = new THREE.WebGLRenderer({ antialias: true })

        renderer.setSize(window.innerWidth, window.innerHeight)
        renderer.setPixelRatio(window.devicePixelRatio)
        threeRef.current.appendChild(renderer.domElement)

        // Create deep space stars
        const starGeometry = new THREE.BufferGeometry()
        const starCount = 3000
        const starVertices = new Float32Array(starCount * 3)

        for (let i = 0; i < starCount * 3; i += 3) {
            starVertices[i] = (Math.random() - 0.5) * 2000
            starVertices[i + 1] = (Math.random() - 0.5) * 2000
            starVertices[i + 2] = -Math.random() * 2000
        }

        starGeometry.setAttribute('position', new THREE.BufferAttribute(starVertices, 3))

        // Star texture for glowing effect
        const createStarTexture = () => {
            const canvas = document.createElement('canvas')
            canvas.width = 16
            canvas.height = 16
            const ctx = canvas.getContext('2d')!
            const gradient = ctx.createRadialGradient(8, 8, 0, 8, 8, 8)
            gradient.addColorStop(0, 'rgba(255,255,255,1)')
            gradient.addColorStop(0.2, 'rgba(0,212,255,0.8)')
            gradient.addColorStop(1, 'rgba(0,0,0,0)')
            ctx.fillStyle = gradient
            ctx.fillRect(0, 0, 16, 16)
            return new THREE.CanvasTexture(canvas)
        }

        const starMaterial = new THREE.PointsMaterial({
            size: 4,
            transparent: true,
            map: createStarTexture(),
            blending: THREE.AdditiveBlending,
            depthWrite: false
        })

        const stars = new THREE.Points(starGeometry, starMaterial)
        scene.add(stars)

        // Animation Loop for Three.js
        let animationFrameId: number
        const animateThree = () => {
            animationFrameId = requestAnimationFrame(animateThree)
            stars.rotation.y += 0.0002
            stars.rotation.x += 0.0001
            renderer.render(scene, camera)
        }
        animateThree()

        // Handle Window Resize for Three.js
        const handleResize = () => {
            camera.aspect = window.innerWidth / window.innerHeight
            camera.updateProjectionMatrix()
            renderer.setSize(window.innerWidth, window.innerHeight)
        }
        window.addEventListener('resize', handleResize)

        return () => {
            window.removeEventListener('resize', handleResize)
            cancelAnimationFrame(animationFrameId)
            if (threeRef.current) {
                threeRef.current.removeChild(renderer.domElement)
            }
            starGeometry.dispose()
            starMaterial.dispose()
            renderer.dispose()
        }
    }, [])

    useEffect(() => {
        // --- 2D CANVAS FOR MOUSE TRAIL & RIPPLES ---
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        let width = window.innerWidth
        let height = window.innerHeight
        canvas.width = width
        canvas.height = height

        const handleResize = () => {
            width = window.innerWidth
            height = window.innerHeight
            canvas.width = width
            canvas.height = height
        }
        window.addEventListener('resize', handleResize)

        // Particles state
        interface Particle {
            x: number
            y: number
            vx: number
            vy: number
            life: number
            maxLife: number
            size: number
            color: string
        }

        const particles: Particle[] = []

        // Config colors
        const colors = ['#00d4ff', '#ffffff', '#ffaa00', '#ff00aa', '#aa00ff']

        const createParticles = (x: number, y: number, count: number, isExplosion = false) => {
            for (let i = 0; i < count; i++) {
                const speed = isExplosion ? Math.random() * 5 + 2 : Math.random() * 2 + 0.5
                const angle = Math.random() * Math.PI * 2
                particles.push({
                    x,
                    y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    life: 1,
                    maxLife: isExplosion ? Math.random() * 60 + 60 : Math.random() * 30 + 30,
                    size: Math.random() * 3 + 1,
                    color: colors[Math.floor(Math.random() * colors.length)]
                })
            }
        }

        const handleMouseMove = (e: MouseEvent) => {
            // Trail effect
            createParticles(e.clientX, e.clientY, 2)
        }

        const handleClick = (e: MouseEvent) => {
            // Explosion effect
            createParticles(e.clientX, e.clientY, 30, true)
        }

        window.addEventListener('mousemove', handleMouseMove)
        window.addEventListener('click', handleClick)

        // Animation loop
        let animationFrameId: number
        const animateCanvas = () => {
            animationFrameId = requestAnimationFrame(animateCanvas)
            ctx.clearRect(0, 0, width, height)

            // Update & Draw Particles
            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i]
                p.x += p.vx
                p.y += p.vy
                p.life++
                // Gravity & friction for explosion, just friction for trail
                p.vx *= 0.95
                p.vy *= 0.95

                const alpha = 1 - p.life / p.maxLife

                ctx.beginPath()
                ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
                ctx.fillStyle = p.color
                ctx.globalAlpha = alpha
                ctx.fill()
                ctx.globalAlpha = 1

                if (p.life >= p.maxLife) {
                    particles.splice(i, 1)
                }
            }
        }
        animateCanvas()

        return () => {
            window.removeEventListener('resize', handleResize)
            window.removeEventListener('mousemove', handleMouseMove)
            window.removeEventListener('click', handleClick)
            cancelAnimationFrame(animationFrameId)
        }
    }, [])

    return (
        <div className="background-container">
            <div ref={threeRef} className="three-layer" />
            <canvas ref={canvasRef} className="canvas-layer" />
        </div>
    )
}
