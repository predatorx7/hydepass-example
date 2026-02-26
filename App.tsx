import { useEffect, useState } from 'react';
import {
  Text,
  View,
  StyleSheet,
  TextInput,
  Button,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Clipboard,
  Pressable,
  Modal,
  TouchableOpacity,
} from 'react-native';
import type {
  KeyboardTypeOptions,
  InputModeOptions,
} from 'react-native';
import { ReclaimVerification } from '@reclaimprotocol/inapp-rn-sdk';
import Snackbar from 'react-native-snackbar';
// Duplicate ./.env.example.json to ./.env.json and enter your reclaim app id & secrets
// Note: reclaim app id & secrets is not needed if you start verification at backend 
import config from './.env.json';

const reclaimVerification = new ReclaimVerification();

type VerificationMode = 'providerId' | 'jsonConfig' | 'url';

export default function App() {
  const [verificationMethod, setVerificationMethod] = useState<VerificationMode>('providerId');
  const [selectedTeeOptionValue, setSelectedTeeOptionValue] = useState<boolean | null>(false);
  const [inputText, setInputText] = useState('6d3f6753-7ee6-49ee-a545-62f1b1822ae5');
  const [result, setResult] = useState<ReclaimVerification.Response | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showTeeDropdown, setShowTeeDropdown] = useState(false);

  useEffect(() => {
    reclaimVerification.addEventListener('sessionIdentityUpdate', (event) => {
      console.info({ type: 'ReclaimEvent', name: 'sessionIdentityUpdate', value: event });
    });
  }, []);

  const verificationOptions = [
    { label: 'Provider ID', value: 'providerId' },
    { label: 'JSON Config', value: 'jsonConfig' },
    { label: 'URL', value: 'url' },
  ];

  const teeOptions = [
    { label: 'Auto', value: null },
    { label: 'Enabled', value: true },
    { label: 'Disabled', value: false },
  ];

  const selectedOption = verificationOptions.find(option => option.value === verificationMethod);

  const selectedTeeOption = teeOptions.find(option => option.value === selectedTeeOptionValue);

  const getInputPlaceholder = () => {
    switch (verificationMethod) {
      case 'providerId':
        return 'Enter Provider ID';
      case 'jsonConfig':
        return 'Enter JSON Configuration';
      case 'url':
        return 'Enter Verification URL';
    }
  };

  const assert = (condition: any, message: string) => {
    if (!condition) {
      throw new Error(message);
    }
  };

  const handleStartVerification = async () => {
    if (!inputText) {
      Snackbar.show({
        text: 'Input is required',
        duration: Snackbar.LENGTH_LONG,
      });
      return;
    }

    try {
      switch (verificationMethod) {
        case 'providerId':
          assert(config.REACT_APP_RECLAIM_APP_ID, 'RECLAIM_APP_ID is not set');
          assert(config.REACT_APP_RECLAIM_APP_SECRET, 'RECLAIM_APP_SECRET is not set');
          break;
        case 'jsonConfig':
          break;
        case 'url':
          break;
      }

      await reclaimVerification.setConsoleLogging(true);

      const overridesConfig: ReclaimVerification.OverrideConfig = {
        provider: {
          callback: async (request) => {
            console.info({ request });
            const result = await fetch('https://api.reclaimprotocol.org/api/providers/' + request.providerId)
            const providerConfigRaw = (await result.json()).providers;
            const providerConfig = JSON.stringify(providerConfigRaw);
            console.info({ providerConfig });
            return providerConfig;
          }
        },
        featureOptions: {
          cookiePersist: false,
          singleReclaimRequest: false,
          idleTimeThresholdForManualVerificationTrigger: 6,
          sessionTimeoutForManualVerificationTrigger: 120,
          attestorBrowserRpcUrl: 'https://overmournful-angelina-hyperconfidently.ngrok-free.dev/browser-rpc',
          // attestorBrowserRpcUrl: 'https://attestor.reclaimprotocol.org:444/browser-rpc',
          isAIFlowEnabled: false,
          manualReviewMessage: '{ "message": "Tap Share to send data for manual review", "submitLabel": "Share", "canSubmit": true, "rule": "TIMEOUT" }',
          loginPromptMessage: '{ "message": "Please login to continue verification", "ctaLabel": "Already Logged In" }',
          useTEE: false,
          interceptorOptions: '{"disableFormIntercept":true,"delayFormSubmitForFetch":false,"interceptionMethod":"PROXY"}',
          claimCreationTimeoutDurationInMins: 2,
          sessionNoActivityTimeoutDurationInMins: 3,
          aiProviderNoActivityTimeoutDurationInSecs: 40,
          pageLoadedCompletedDebounceTimeoutMs: 7000,
          potentialLoginTimeoutS: 30,
          screenshotCaptureIntervalSeconds: 2,
          // teekurl and teeturl won't be used if tee isn't used. It can be updated to garbage value if you don't use TEEs.
          teeUrls: '{"teekUrl":"wss://tee-k.reclaimprotocol.org/ws","teetUrl":"wss://tee-t-gcp.reclaimprotocol.org/ws","teeAttestorUrl":"wss://attestor.reclaimprotocol.org:444/ws"}',
        },
        logConsumer: {
          canSdkCollectTelemetry: false,
          canSdkPrintLogs: true,
          onLogs: logJsonString => {
            // You can directly send and handle logs on your server
            // or you can parse logs and view them here
            const entry = reclaimVerification.parseLog(logJsonString);
            if (entry.eventType) {
              // Logs that have eventType are important milestones or errors in the user's verification journey
              console.info(`[Reclaim SDK] `, entry)
            } else {
              console.info('log ', entry);
            }
          }
        },
        sessionManagement: {
          onLog: event => {
            console.log('[Reclaim Session]', event);
          },
          onSessionCreateRequest: async event => {
            console.log('[Reclaim Session Create]', event);

            return {
              sessionId: '0x0',
              resolvedProviderVersion: '0.0.0'
            };
          },
          onSessionUpdateRequest: async event => {
            console.log('[Reclaim Session Update]', event);

            return true;
          }
        },
        appInfo: {
          appName: 'HydePass',
          appImageUrl: 'https://placehold.co/400x400/png'
        },
        capabilityAccessToken: config.REACT_APP_RECLAIM_CAPABILITY_ACCESS_TOKEN,
      }

      console.info({ overridesConfig });

      await reclaimVerification.setOverrides(overridesConfig);

      await reclaimVerification.setVerificationOptions({
        canDeleteCookiesBeforeVerificationStarts: true,
        // Use this with attestor that needs auth
        fetchAttestorAuthenticationRequest: undefined,
        claimCreationType: 'standalone',
        canAutoSubmit: true,
        isCloseButtonVisible: true,
        locale: 'en',
        useTeeOperator: selectedTeeOptionValue,
      });

      let verificationResult: ReclaimVerification.Response;
      switch (verificationMethod) {
        case 'providerId':
          const params: ReclaimVerification.Request = {
            appId: '00',
            secret: '00',
            providerId: inputText,
          }
          console.info({
            params,
          });
          verificationResult = await reclaimVerification.startVerification(params);
          break;
        case 'jsonConfig':
          verificationResult = await reclaimVerification.startVerificationFromJson(JSON.parse(inputText));
          break;
        case 'url':
          verificationResult = await reclaimVerification.startVerificationFromUrl(inputText);
          break;
      }
      setResult(verificationResult);
    } catch (error) {
      console.info({
        verificationError: error,
      });
      if (error instanceof ReclaimVerification.ReclaimVerificationException) {
        switch (error.type) {
          case ReclaimVerification.ExceptionType.Cancelled:
            Snackbar.show({
              text: 'Verification cancelled',
              duration: Snackbar.LENGTH_LONG,
            });
            break;
          case ReclaimVerification.ExceptionType.Dismissed:
            Snackbar.show({
              text: 'Verification dismissed',
              duration: Snackbar.LENGTH_LONG,
            });
            break;
          case ReclaimVerification.ExceptionType.SessionExpired:
            Snackbar.show({
              text: 'Verification session expired',
              duration: Snackbar.LENGTH_LONG,
            });
            break;
          case ReclaimVerification.ExceptionType.Failed:
          default:
            Snackbar.show({
              text: 'Verification failed',
              duration: Snackbar.LENGTH_LONG,
            });
        }
      } else {
        Snackbar.show({
          text: error instanceof Error ? error.message : 'An unknown verification error occurred',
          duration: Snackbar.LENGTH_LONG,
        });
      }
    }
  };

  const copyProof = async () => {
    if (!result) {
      Snackbar.show({
        text: 'No proof to copy',
        duration: Snackbar.LENGTH_LONG,
      });
      return;
    }
    try {
      Clipboard.setString(JSON.stringify(result));
      Snackbar.show({
        text: 'Proof copied to clipboard',
        duration: Snackbar.LENGTH_LONG,
      });
    } catch (error) {
      Snackbar.show({
        text: error instanceof Error ? error.message : 'Failed to copy proof',
        duration: Snackbar.LENGTH_LONG,
      });
    }
  }

  const onPing = async () => {
    try {
      const result = await reclaimVerification.ping();
      if (result) {
        Snackbar.show({
          text: 'Received ping',
          duration: Snackbar.LENGTH_LONG,
        });
      }
    } catch (error) {
      console.error(error);
      Snackbar.show({
        text: error instanceof Error ? error.message : 'Ping failed',
        duration: Snackbar.LENGTH_LONG,
      });
    }
  };
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar />

      {/* App Bar */}
      <View style={styles.appBar}>
        <Text style={styles.appBarTitle}>
          Reclaim React Native InApp SDK Example
        </Text>
      </View>

      {/* Main Content */}
      <View style={styles.content}>
        {/* Verification Method Dropdown */}
        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#000000' }}>
            Verification Mode
          </Text>
          <Pressable
            onPress={() => setShowDropdown(true)}
            style={{
              borderWidth: 1,
              borderColor: '#cccccc',
              borderRadius: 8,
              backgroundColor: '#ffffff',
              padding: 15,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Text style={{ fontSize: 16, color: '#000000' }}>
              {selectedOption?.label || 'Select verification mode'}
            </Text>
            <Text style={{ fontSize: 16, color: '#666666' }}>▼</Text>
          </Pressable>

          <Modal
            visible={showDropdown}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setShowDropdown(false)}
          >
            <TouchableOpacity
              style={{
                flex: 1,
                backgroundColor: 'rgba(0, 0, 0, 0.5)',
                justifyContent: 'center',
                alignItems: 'center',
              }}
              activeOpacity={1}
              onPress={() => setShowDropdown(false)}
            >
              <View
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: 12,
                  padding: 20,
                  width: '80%',
                  maxWidth: 300,
                }}
              >
                <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 15, textAlign: 'center' }}>
                  Select Verification Mode
                </Text>
                {verificationOptions.map((option) => (
                  <TouchableOpacity
                    key={option.value}
                    style={{
                      paddingVertical: 12,
                      paddingHorizontal: 16,
                      borderBottomWidth: 1,
                      borderBottomColor: '#f0f0f0',
                      backgroundColor: verificationMethod === option.value ? '#f0f8ff' : 'transparent',
                    }}
                    onPress={() => {
                      setVerificationMethod(option.value as VerificationMode);
                      setInputText('');
                      setShowDropdown(false);
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 16,
                        color: verificationMethod === option.value ? '#007AFF' : '#000000',
                        fontWeight: verificationMethod === option.value ? '600' : '400',
                      }}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={{
                    marginTop: 10,
                    paddingVertical: 12,
                    paddingHorizontal: 16,
                    alignItems: 'center',
                  }}
                  onPress={() => setShowDropdown(false)}
                >
                  <Text style={{ fontSize: 16, color: '#666666' }}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </Modal>
        </View>

        <TextInput
          style={[styles.input, verificationMethod === 'jsonConfig' && styles.jsonInput]}
          value={inputText}
          onChangeText={setInputText}
          inputMode={((): InputModeOptions => {
            switch (verificationMethod) {
              case 'providerId':
              case 'jsonConfig':
                return 'text';
              case 'url':
                return 'url';
            }
          })()}
          keyboardType={((): KeyboardTypeOptions => {
            switch (verificationMethod) {
              case 'providerId':
              case 'jsonConfig':
                return 'default';
              case 'url':
                return 'url';
            }
          })()}
          autoCapitalize={'none'}
          placeholder={getInputPlaceholder()}
          placeholderTextColor="#666"
          multiline={verificationMethod === 'jsonConfig'}
          numberOfLines={verificationMethod === 'jsonConfig' ? 4 : 1}
        />

        {/* Verification Method Dropdown */}
        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#000000' }}>
            TEE Mode
          </Text>
          <Pressable
            onPress={() => setShowTeeDropdown(true)}
            style={{
              borderWidth: 1,
              borderColor: '#cccccc',
              borderRadius: 8,
              backgroundColor: '#ffffff',
              padding: 15,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Text style={{ fontSize: 16, color: '#000000' }}>
              {selectedTeeOption?.label || 'Select TEE mode'}
            </Text>
            <Text style={{ fontSize: 16, color: '#666666' }}>▼</Text>
          </Pressable>

          <Modal
            visible={showTeeDropdown}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setShowTeeDropdown(false)}
          >
            <TouchableOpacity
              style={{
                flex: 1,
                backgroundColor: 'rgba(0, 0, 0, 0.5)',
                justifyContent: 'center',
                alignItems: 'center',
              }}
              activeOpacity={1}
              onPress={() => setShowTeeDropdown(false)}
            >
              <View
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: 12,
                  padding: 20,
                  width: '80%',
                  maxWidth: 300,
                }}
              >
                <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 15, textAlign: 'center' }}>
                  Select TEE Mode
                </Text>
                {teeOptions.map((option) => (
                  <TouchableOpacity
                    key={`${option.value}`}
                    style={{
                      paddingVertical: 12,
                      paddingHorizontal: 16,
                      borderBottomWidth: 1,
                      borderBottomColor: '#f0f0f0',
                      backgroundColor: selectedTeeOptionValue === option.value ? '#f0f8ff' : 'transparent',
                    }}
                    onPress={() => {
                      setSelectedTeeOptionValue(option.value);
                      setInputText('');
                      setShowDropdown(false);
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 16,
                        color: selectedTeeOptionValue === option.value ? '#007AFF' : '#000000',
                        fontWeight: selectedTeeOptionValue === option.value ? '600' : '400',
                      }}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={{
                    marginTop: 10,
                    paddingVertical: 12,
                    paddingHorizontal: 16,
                    alignItems: 'center',
                  }}
                  onPress={() => setShowTeeDropdown(false)}
                >
                  <Text style={{ fontSize: 16, color: '#666666' }}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </Modal>
        </View>

        <Button
          title="Start Verification"
          onPress={handleStartVerification}
        />

        <Text style={styles.button} ></Text>

        <Button
          title="Ping"
          onPress={onPing}
        />

        {/* Result Display */}
        <ScrollView style={styles.resultContainer}>
          {result && (
            <Text style={styles.resultText} onPress={copyProof} >
              {JSON.stringify(result, null, 2)}
            </Text>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  appBar: {
    backgroundColor: '#2196F3',
    padding: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  appBarTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  dropdownContainer: {
    marginBottom: 16,
  },
  dropdownLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#333',
  },
  dropdown: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 4,
    backgroundColor: '#f9f9f9',
  },
  orLabel: {
    flex: 0,
    padding: 6,
  },
  button: {
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 4,
    padding: 8,
    marginBottom: 16,
  },
  jsonInput: {
    height: 100,
    textAlignVertical: 'top',
  },
  resultContainer: {
    marginTop: 16,
    flex: 1,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 4,
    padding: 8,
  },
  resultText: {
    fontFamily: 'monospace',
  },
});