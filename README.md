# BestRockTogether
Allows minecraft bedrock player to connect to a custom server when playing on consoles.

## how to use 
your android device and your console must be on the same local network.

input server ip, server port and click "start proxy"
(default port fort minecraft bedrock/pocket edition is 19132)

Their could be some improvement but i don't understand how bedrockTogether manage to switch to a direct connection between server and client.

## how does it work ?

The app starts a proxy on your phone, the proxy receives the packets from the client (PS5,Xbox...) and transfers it to the server ip and ports you provided.

## why ?
Console players are limited to the servers shown in minecraft bedrock, they can't add a private server.
I've used bedrockTogether, great app but so much adds that i decided to make a free, open source version. 
I don't want to pay to put it on stores so i'll just put it here. 

# IOS users
sorry but can't do anything for you, i'll probably do a version to run on computers in order to let every one play with their friends for free.

## Experimental desktop transfer prototype

A separate [desktop prototype](transfer-desktop/README.md) explores direct Bedrock Transfer packets instead of a permanent proxy. It is an early LAN-only development preview, **not an Android update** and not yet tested on a real console. No new APK is included.
