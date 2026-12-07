# **CinePi — Dual-Mode Wi-Fi and Internet Sharing**

## **Project overview**

We are developing an improved wireless networking system for **CinePi running Cinemate on a Raspberry Pi 5** that allows the camera to simultaneously host its own Wi-Fi hotspot, connect to external Wi-Fi networks, and share internet access with connected devices.

The system should remain optimized for high-performance RAW video recording while providing flexible networking capabilities without requiring additional hardware.

## **Current problem**

Cinemate currently manages its own Wi-Fi hotspot. When manually connecting the Raspberry Pi to an external Wi-Fi network, Cinemate eventually overrides that connection and restores its hotspot.

This prevents the camera from simultaneously providing wireless camera controls and internet connectivity to connected devices.

## **Primary goal**

Allow the Raspberry Pi's built-in wireless radio to operate simultaneously as a Wi-Fi client (STA) and an access point (AP).

Users should be able to remain connected to the CinePi hotspot while the camera manages its upstream internet connection independently, with minimal interruptions.

## **Proposed operating modes**

| Feature               | Internet mode | Filming mode | Performance mode |
| --------------------- | ------------- | ------------ | ---------------- |
| RAW recording         | Enabled       | Enabled      | Enabled          |
| CinePi hotspot        | Enabled       | Enabled      | Disabled         |
| Remote camera control | Enabled       | Enabled      | Disabled         |
| Wireless preview      | Enabled       | Enabled      | Disabled         |
| External Wi-Fi        | Enabled       | Optional     | Disabled         |
| Internet sharing      | Enabled       | Disabled     | Disabled         |
| Resource overhead     | Highest       | Low          | Lowest           |

### **Internet mode**

Allows CinePi to function as a portable wireless router while maintaining camera functionality.

### **Filming mode**

Prioritizes recording reliability by preventing internet traffic from being routed through the camera while retaining wireless camera controls and monitoring.

### **Performance mode**

Disables wireless networking entirely to maximize available processing power, thermal headroom and battery efficiency.

## **Desired functionality**

- Simultaneous hotspot and external Wi-Fi connectivity.
- Automatic connection to previously saved Wi-Fi networks.
- Internet sharing using NAT, DHCP and DNS forwarding.
- Hotspot operation even when no internet connection is available.
- Physical switch, software menu or web interface for changing networking modes.
- Optional automatic suspension of internet sharing during recording.
- Automatic restoration of internet sharing after recording stops.
- Configurable internet bandwidth limitations.
- Automatic wireless channel synchronization.
- Persistent configuration across reboots.
- Integration with Cinemate's existing settings and control systems.
- Optional support for a secondary USB Wi-Fi adapter.

## **Design principles**

Recording reliability must always take priority over networking convenience.

The implementation should be:

- **Lightweight:** Minimize CPU, memory and power consumption.
- **Non-disruptive:** Avoid restarting the hotspot unnecessarily.
- **Offline-capable:** Never require internet access for camera operation.
- **Fault-tolerant:** Recover automatically from network failures.
- **Integrated:** Avoid competing network management services.
- **Configurable:** Allow users to choose their preferred networking behavior.
- **Open-source:** Make the functionality suitable for eventual contribution to the Cinemate community.

## **Current development status**

**Hardware capability verified**

Wireless driver advertises simultaneous AP+STA support.

**Test simultaneous wireless interfaces**

Create wlan0 and ap0 on a single physical radio.

**Verify internet sharing**

Configure NetworkManager routing and test connected clients.

**Implement networking modes**

Control forwarding without interrupting local camera access.

**Benchmark recording performance**

Measure dropped frames, CPU usage, temperature and power consumption.

**Develop persistent network management**

Handle startup, reconnection, channel selection and failures.

**Integrate with Cinemate**

Add settings, physical controls and recording-state automation.

### **Known limitations**

The Raspberry Pi's built-in Wi-Fi radio supports simultaneous AP+STA operation but requires both interfaces to use the same wireless channel. Switching upstream networks may therefore temporarily interrupt the hotspot.

We have not yet verified actual concurrent operation, inspected Cinemate's installed hotspot management implementation, or measured the impact on recording performance. The three operating modes and automatic recording-state integration are proposed design decisions rather than existing Cinemate functionality.

## **Ultimate objective**

Create a native Cinemate networking subsystem that turns CinePi into a **self-contained, network-aware cinema camera** capable of providing internet connectivity, wireless monitoring and remote control while dynamically prioritizing recording performance.

Ideally, this becomes a reusable feature that can be contributed back to the Cinemate project for other CinePi builders.