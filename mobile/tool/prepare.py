#!/usr/bin/env python3
"""Turns a fresh `flutter create` project into the Fast Technology / High Technology customer app.

usage: prepare.py <co> <project_dir> <mobile_src_dir>
"""
import os, re, shutil, sys

co, proj, src = sys.argv[1], sys.argv[2], sys.argv[3]
APPS = {
    'ft': {'label': 'Fast Technology', 'scheme': 'ftcustomer'},
    'ht': {'label': 'High Technology', 'scheme': 'htcustomer'},
}
app = APPS[co]

# 1. our code, assets and packages
shutil.rmtree(os.path.join(proj, 'lib'), ignore_errors=True)
shutil.copytree(os.path.join(src, 'lib'), os.path.join(proj, 'lib'))
shutil.rmtree(os.path.join(proj, 'assets'), ignore_errors=True)
shutil.copytree(os.path.join(src, 'assets'), os.path.join(proj, 'assets'))
shutil.copy(os.path.join(src, 'pubspec.yaml'), os.path.join(proj, 'pubspec.yaml'))
shutil.rmtree(os.path.join(proj, 'test'), ignore_errors=True)
with open(os.path.join(proj, 'flutter_launcher_icons.yaml'), 'w') as f:
    f.write(f'flutter_launcher_icons:\n  android: true\n  ios: false\n  image_path: "assets/icon-{co}.png"\n  min_sdk_android: 21\n')

# 2. Android manifest: name, internet, links back from the browser, opening phone / WhatsApp links
mp = os.path.join(proj, 'android/app/src/main/AndroidManifest.xml')
m = open(mp).read()
m = re.sub(r'android:label="[^"]*"', f'android:label="{app["label"]}"', m, count=1)
if 'android.permission.INTERNET' not in m:
    m = m.replace('<application', '<uses-permission android:name="android.permission.INTERNET"/>\n    <application', 1)
deep = f'''
            <intent-filter>
                <action android:name="android.intent.action.VIEW"/>
                <category android:name="android.intent.category.DEFAULT"/>
                <category android:name="android.intent.category.BROWSABLE"/>
                <data android:scheme="{app["scheme"]}"/>
            </intent-filter>
        </activity>'''
m = m.replace('</activity>', deep, 1)
queries = '''<queries>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="https"/></intent>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="tel"/></intent>
        <intent><action android:name="android.intent.action.DIAL"/></intent>'''
if '<queries>' in m:
    m = m.replace('<queries>', queries, 1)
else:
    m = m.replace('</manifest>', queries + '\n    </queries>\n</manifest>', 1)
open(mp, 'w').write(m)

# 3. release signing with our own key (same key every build, so updates install over the old app)
g = os.path.join(proj, 'android/app/build.gradle')
gk = g + '.kts'
if os.path.exists(gk):
    s = open(gk).read()
    block = '''    signingConfigs {
        create("release") {
            storeFile = file(System.getenv("KS_FILE"))
            storePassword = System.getenv("KS_PASS")
            keyAlias = "customer"
            keyPassword = System.getenv("KS_PASS")
        }
    }

    buildTypes {'''
    s = s.replace('    buildTypes {', block, 1)
    s = s.replace('signingConfig = signingConfigs.getByName("debug")', 'signingConfig = signingConfigs.getByName("release")')
    open(gk, 'w').write(s)
else:
    s = open(g).read()
    block = '''    signingConfigs {
        release {
            storeFile = file(System.getenv("KS_FILE"))
            storePassword = System.getenv("KS_PASS")
            keyAlias = "customer"
            keyPassword = System.getenv("KS_PASS")
        }
    }

    buildTypes {'''
    s = s.replace('    buildTypes {', block, 1)
    s = re.sub(r'signingConfig\s*=?\s*signingConfigs\.debug', 'signingConfig = signingConfigs.release', s)
    open(g, 'w').write(s)
print('prepared', co, proj)
